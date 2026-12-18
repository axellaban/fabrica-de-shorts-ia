"""    python panel/pruebas/prueba_ideas.py

El generador de ideas sin gastar Claude: la llamada al modelo se cambia por una de mentira y se comprueba lo que no depende
de él: las barajas (pasan todas las cartas antes de repetirse ninguna), el troceado de la respuesta, la memoria de lo ya
hecho y que una idea repetida se pide otra vez."""
import json
import os
import re
import sys
import tempfile
from pathlib import Path

os.environ["FABRICA_DATOS"] = tempfile.mkdtemp(prefix="fabrica-ideas-")
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
sys.stdout.reconfigure(encoding="utf-8")

import ideas  # noqa: E402

fallos = []


def comprueba(que: str, ok: bool, detalle: object = "") -> None:
    print(("  ✓ " if ok else "  ✗ ") + que + (f"  → {detalle}" if detalle != "" and not ok else ""))
    if not ok:
        fallos.append(que)


print("Las barajas")
cartas = ["a", "b", "c", "d", "e"]
tres = [ideas._saca("prueba", cartas) for _ in range(15)]
comprueba("cada vuelta pasa por todas las cartas", all(sorted(tres[i:i + 5]) == cartas for i in (0, 5, 10)), tres)
comprueba("al barajar de nuevo no empieza por la última", tres[4] != tres[5] and tres[9] != tres[10], tres)
comprueba("se guardan en disco", ideas.BARAJAS.is_file())
comprueba("una carta que ya no existe no vuelve a salir", ideas._saca("prueba", ["a", "z"]) in ("a", "z"))
for nicho, x in ideas.NICHOS.items():
    comprueba(f"«{x[0]}» tiene al menos 20 temas distintos", len(set(x[4])) == len(x[4]) >= 20, len(x[4]))

print("El troceado de la respuesta")
buena = """CANDIDATAS
1. Fulano de Tal, hizo esto, Lugo, 1901
2. Mengana Pérez, hizo lo otro, Lima, 1950
IDEA
Él serró la vía por tres sitios, y el tren pasó.

En 1901, un ingeniero de Lugo… y fin.
FICHA
protagonista: Fulano de Tal
suceso: sierra la vía del tren en Lugo en 1901
mecanismo: la dilatación del acero
"""
idea, ficha, cand = ideas._trocea(buena)
comprueba("la idea sale limpia, sin lista ni ficha", idea.startswith("Él serró") and idea.endswith("y fin.") and "FICHA" not in idea, idea)
comprueba("la ficha, con sus tres datos", ficha == {"protagonista": "Fulano de Tal", "suceso": "sierra la vía del tren en Lugo en 1901",
                                                  "mecanismo": "la dilatación del acero"}, ficha)
comprueba("las candidatas, aparte", len(cand) == 2, cand)
idea, ficha, _ = ideas._trocea("**CANDIDATAS**\n1. Uno\n**IDEA:** «Si silbas, obedece.\n\nPasó así.»\n**FICHA**\n- Protagonista: Ana Ruiz\n- Suceso: algo\n")
comprueba("con markdown, la idea en la misma línea y comillas", idea == "Si silbas, obedece.\n\nPasó así." and ficha.get("protagonista") == "Ana Ruiz", (idea, ficha))
_, ficha, _ = ideas._trocea("IDEA\nUna.\nFICHA\nprotagonista: (Ana Ruiz)\nsuceso: Lanza el Vanguard 1 (1958)\nmecanismo: x")
comprueba("los paréntesis de la plantilla se quitan; los del dato, no", ficha.get("protagonista") == "Ana Ruiz"
          and ficha.get("suceso") == "Lanza el Vanguard 1 (1958)", ficha)
idea, ficha, _ = ideas._trocea("Él hizo algo raro.\n\nY salió bien.")
comprueba("sin etiquetas, la idea es el texto entero", idea == "Él hizo algo raro.\n\nY salió bien." and ficha == {}, idea)
idea, _, _ = ideas._trocea("1. Uno\n2. Dos\n\nÉl hizo algo raro.\n\nIdealmente salió bien.")
comprueba("sin etiquetas, fuera la lista del principio", idea.startswith("Él hizo") and "Idealmente" in idea, idea)

print("Quién protagoniza")
for texto, esperado in [("Robert H. Goddard", {"goddard"}), ("el físico Robert Goddard", {"goddard"}),
                        ("Lazzaro Spallanzani y Donald Griffin", {"spallanzani", "griffin"}),
                        ("Dan McCrum, periodista del Financial Times", {"mccrum"}), ("Unos artilleros israelíes", set()),
                        ("Los padres de una guardería de Haifa", set()), ("Ludwig van Beethoven (músico)", {"beethoven"}),
                        ("La tripulación del Apolo 13", set())]:
    comprueba(f"«{texto}»", ideas._apellidos(texto) == esperado, ideas._apellidos(texto))

print("La memoria")
hist = [{"nicho": "espacio", "texto": "", "protagonista": "Robert Goddard", "suceso": "el New York Times se burla de su cohete en 1920",
         "mecanismo": "acción y reacción"},
        {"nicho": "", "texto": "Él se fijó en cómo parpadeaba su ojo. En los sesenta, Robert Kearns, un ingeniero…", "protagonista": "",
         "suceso": "", "mecanismo": ""}]
comprueba("el mismo apellido es la misma historia", ideas._repite({"protagonista": "Robert H. Goddard", "suceso": "otra cosa"}, hist) is hist[0])
comprueba("el mismo nombre de pila no", ideas._repite({"protagonista": "Robert Wood", "suceso": "un espejo de mercurio en 1909"}, hist) is None)
comprueba("un apellido que sale en el texto de un vídeo", ideas._repite({"protagonista": "Bob Kearns", "suceso": "demanda a Ford"}, hist) is hist[1])
comprueba("un grupo, por el suceso", ideas._repite({"protagonista": "Un periódico", "suceso": "el New York Times se burla del cohete en 1920"}, hist) is hist[0])
videos = Path(tempfile.mkdtemp(prefix="fabrica-ideas-videos-"))
(videos / "uno").mkdir()
(videos / "uno" / "encargo.json").write_text(json.dumps({"idea": "", "nicho": "el espacio"}), encoding="utf-8")
(videos / "uno" / "guion.txt").write_text("Un periódico se burló de un cohete.\nVerás, un profesor…", encoding="utf-8")
(videos / "dos").mkdir()
(videos / "dos" / "encargo.json").write_text(json.dumps({"idea": "Él vendió la Torre Eiffel a un chatarrero, y no era suya. " * 2}), encoding="utf-8")
de = ideas.de_videos([videos / "uno", videos / "dos"])
comprueba("de un vídeo sin idea se toma su guion; de uno con idea, la idea", len(de) == 2 and de[0].startswith("Un periódico") and de[1].startswith("Él vendió"), de)

print("Una idea repetida se pide otra vez")
respuestas = ["CANDIDATAS\n1. a\nIDEA\nÉl quería un cohete.\n\nRobert Goddard…\nFICHA\nprotagonista: Robert Goddard\nsuceso: el Times se burla en 1920\nmecanismo: acción y reacción",
              "CANDIDATAS\n1. b\nIDEA\nÉl frenó para alcanzar.\n\nBuzz Aldrin…\nFICHA\nprotagonista: Buzz Aldrin\nsuceso: la Gemini 4 no alcanza su cohete en 1965\nmecanismo: frenar para adelantar"]
pedidos = []


def de_mentira(claude, modelo, entorno, prompt, limite=0):
    pedidos.append(prompt)
    return respuestas[min(len(pedidos), len(respuestas)) - 1], {"total_cost_usd": 0.05}


ideas._llama = de_mentira
ya = ["Él quería estrellar un cohete con pólvora en la Luna. En 1920, el físico Robert Goddard publicó la idea y…"]
r = ideas.genera(Path("."), "claude", {}, "espacio", "es-ES", "claude-opus-5-5", ya)
comprueba("devuelve la segunda, no la repetida", r["idea"].startswith("Él frenó") and r["ficha"]["protagonista"] == "Buzz Aldrin", r)
comprueba("lo que ya había va en la lista de hechas", "Robert Goddard publicó" in pedidos[0])
comprueba("la segunda petición dice cuál estaba hecha", len(pedidos) == 2 and "ya está hecha" in pedidos[1] and "ya está hecha" not in pedidos[0])
n1 = int(re.search(r"Desarrolla la número (\d)", pedidos[0]).group(1))
n2 = int(re.search(r"Desarrolla la número (\d)", pedidos[1]).group(1))
comprueba("y pide la candidata siguiente", n2 == n1 % ideas.CANDIDATAS + 1, (n1, n2))
reg = [json.loads(x) for x in ideas.REGISTRO.read_text(encoding="utf-8").splitlines()]
comprueba("se apunta una sola vez, con su ficha, sus intentos y el coste de las dos", len(reg) == 1 and reg[0]["intentos"] == 2
          and reg[0]["ficha"]["protagonista"] == "Buzz Aldrin" and abs(reg[0]["coste_api_usd"] - 0.10) < 1e-9, reg)
pedidos.clear()
respuestas[:] = ["IDEA\nOtra.\nFICHA\nprotagonista: Edwin Aldrin\nsuceso: x\nmecanismo: y", "IDEA\nNueva.\nFICHA\nprotagonista: Ana Ruiz\nsuceso: z\nmecanismo: w"]
r = ideas.genera(Path("."), "claude", {}, "espacio", "es-ES", "claude-opus-5-5", [])
comprueba("la que dio el generador se recuerda sin que nadie se la pase", len(pedidos) == 2 and r["ficha"]["protagonista"] == "Ana Ruiz"
          and "Buzz Aldrin: la Gemini 4" in pedidos[0], r)

print("Los temas de un nicho no se repiten hasta haber pasado todos")
pedidos.clear()
ideas._llama = lambda c, m, e, p, limite=0: (pedidos.append(p) or f"IDEA\nIdea {len(pedidos)}.\nFICHA\nprotagonista: Persona Número{len(pedidos)}x\nsuceso: s{len(pedidos)}\nmecanismo: m", {})
n = len(ideas.NICHOS["inventos"][4])
for _ in range(n):
    ideas.genera(Path("."), "claude", {}, "inventos", "es-ES", "claude-opus-5-5", [])
temas = [re.search(r"hoy toca «(.+?)»", p).group(1) for p in pedidos]
comprueba(f"{n} ideas de Inventos, {n} temas distintos", len(set(temas)) == n, len(set(temas)))
angulos = [re.search(r"que sea una historia (.+?); si no", p).group(1) for p in pedidos]
comprueba("y los empujones también rotan", len(set(angulos)) >= min(n, len(ideas._angulos("inventos"))) - 1, len(set(angulos)))
pedidos.clear()
vistos = {ideas.genera(Path("."), "claude", {}, "sorpresa", "es-ES", "claude-opus-5-5", [])["nicho"] for _ in range(len(ideas.NICHOS))}
comprueba("«sorpresa» pasa por todos los nichos", vistos == set(ideas.NICHOS), vistos)

print("\n" + ("TODO BIEN" if not fallos else f"{len(fallos)} FALLOS: " + "; ".join(fallos)))
sys.exit(1 if fallos else 0)
