"""Un CLI de Claude de mentira que se queda sin uso, para probar que un vídeo espera y sigue solo (`prueba_espera.py`).

Habla como `claude -p --output-format stream-json`: el evento de inicio, los avisos de límite (`rate_limit_event`, con la
forma que tienen en las sesiones de verdad) y el resultado. Lo que hace en cada llamada lo dice FALSO_GUION, una lista
separada por comas, una palabra por llamada:

    limite    rechaza por la ventana de 5 horas, que vuelve en FALSO_VUELVE_S segundos
    semanal   lo mismo, por la ventana semanal
    callado   rechaza por la ventana de 5 horas y no acaba: se queda esperando él, sin decir nada más
    extra     rechaza, pero la cuenta sigue con uso extra de pago: trabaja y pasa la puerta 1
    texto     acaba con el texto de un límite, sin avisos y sin decir la hora
    muere     no dice nada y sale con error
    ok        pasa la puerta 1 del vídeo (deja `investigacion.md` en FALSO_VIDEO)

Cada llamada apunta en FALSO_VIDEO/falso.jsonl sus argumentos y el principio de lo que le llegó por la entrada.
"""
import json
import os
import sys
import time
from pathlib import Path

video = Path(os.environ["FALSO_VIDEO"])
libro = video / "falso.jsonl"
hechas = libro.read_text(encoding="utf-8").splitlines() if libro.exists() else []
guion = [x.strip() for x in os.environ.get("FALSO_GUION", "limite,ok").split(",") if x.strip()]
que = guion[min(len(hechas), len(guion) - 1)]
args = sys.argv[1:]
entrada = sys.stdin.read()
conv = args[args.index("--resume") + 1] if "--resume" in args else f"conv-falsa-{len(hechas) + 1}"
with libro.open("a", encoding="utf-8") as f:
    f.write(json.dumps({"n": len(hechas) + 1, "que": que, "args": args, "entrada": entrada[:300]}, ensure_ascii=False) + "\n")


def di(evento: dict) -> None:
    print(json.dumps(evento, ensure_ascii=False), flush=True)


if que == "muere":
    print("el proceso se cae sin decir nada", file=sys.stderr)
    sys.exit(1)

di({"type": "system", "subtype": "init", "session_id": conv, "model": "claude-opus-5-5"})
coste = 0.5 * (len(hechas) + 1)                      # lo acumulado en la conversación, como hace el CLI al retomar
if que in ("limite", "semanal"):
    tipo = "five_hour" if que == "limite" else "seven_day"
    vuelve = int(time.time() + float(os.environ.get("FALSO_VUELVE_S", "4")))
    ventanas = {"five_hour": {"utilization": 0.97, "resetsAt": vuelve, "status": "allowed_warning"},
                "seven_day": {"utilization": 0.31, "resetsAt": int(time.time()) + 4 * 86400, "status": "allowed"}}
    di({"type": "rate_limit_event", "rate_limit_info": {"status": "allowed_warning", "resetsAt": vuelve, "rateLimitType": "five_hour",
                                                        "utilization": 0.97, "unifiedWindows": ventanas}})
    ventanas[tipo] = {"utilization": 1.0, "resetsAt": vuelve, "status": "rejected"}
    di({"type": "rate_limit_event", "rate_limit_info": {"status": "rejected", "resetsAt": vuelve, "rateLimitType": tipo,
                                                        "unifiedWindows": ventanas}})
    di({"type": "result", "subtype": "error_during_execution", "is_error": True, "num_turns": 3, "duration_ms": 1200,
        "total_cost_usd": coste, "session_id": conv,
        "result": "5-hour limit reached ∙ resets 4am" if que == "limite" else "Weekly limit reached ∙ resets Mon 9am"})
    sys.exit(1)
if que in ("callado", "extra"):
    vuelve = int(time.time() + float(os.environ.get("FALSO_VUELVE_S", "4")))
    di({"type": "rate_limit_event", "rate_limit_info": {"status": "rejected", "resetsAt": vuelve, "rateLimitType": "five_hour",
                                                        "isUsingOverage": que == "extra",
                                                        "overageStatus": "allowed" if que == "extra" else "rejected"}})
    if que == "callado":
        time.sleep(120)                              # no acaba: se queda esperando él a que vuelva el uso
        sys.exit(1)
if que == "texto":
    di({"type": "result", "subtype": "error_during_execution", "is_error": True, "num_turns": 1, "duration_ms": 300,
        "total_cost_usd": coste, "session_id": conv, "result": "You've hit your limit · resets 4am (UTC)"})
    sys.exit(1)
(video / "investigacion.md").write_text("# Investigación de prueba\n", encoding="utf-8")
di({"type": "result", "subtype": "success", "is_error": False, "num_turns": 5, "duration_ms": 2000, "total_cost_usd": coste,
    "session_id": conv, "result": "La puerta 1 está pasada."})
