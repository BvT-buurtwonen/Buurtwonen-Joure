"""Bouwt het dashboard uit de bronbestanden.
Gebruik (vanuit de hoofdmap van de repository): python3 tools/bouw_dashboard.py

- bron/dashboard_code.js   -> apps-script/DashboardScript.gs (als tekst; Google keurt HTML-stukjes in .html-scripts af)
- bron/dashboard_pagina.html -> apps-script/DashboardPagina.html (de huls die het script ophaalt en start)
"""
import json, shutil
code = open("bron/dashboard_code.js", encoding="utf-8").read()
open("apps-script/DashboardScript.gs", "w", encoding="utf-8").write(
    "/** Script van het dashboard als tekst (geen HTML-bestand: Google keurt de HTML-stukjes in het script anders af). Bron: dashboard_code.js */\n"
    "const DASHBOARD_SCRIPT = " + json.dumps(code, ensure_ascii=True) + ";\n")
shutil.copyfile("bron/dashboard_pagina.html", "apps-script/DashboardPagina.html")
print("DashboardScript.gs en DashboardPagina.html bijgewerkt.")
