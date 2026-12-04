"""Controleert of een naam (const/let/var/function/class) op het hoogste niveau in meer dan één .gs-bestand voorkomt.
Apps Script zet alle bestanden in één globale ruimte: een dubbele naam breekt het hele script.
Gebruik: python3 tools/controleer_namen.py   (afsluitcode 1 bij dubbele namen)"""
import re, glob, sys, collections
namen = collections.defaultdict(list)
for f in sorted(glob.glob("apps-script/*.gs")):
    for i, regel in enumerate(open(f, encoding="utf-8"), 1):
        m = re.match(r"^(?:const|let|var|function|class)\s+([A-Za-z_$][\w$]*)", regel)
        if m: namen[m.group(1)].append(f"{f}:{i}")
dubbel = {n: p for n, p in namen.items() if len(p) > 1}
for n, p in sorted(dubbel.items()): print(f"DUBBEL: {n} -> {', '.join(p)}")
print("Geen dubbele namen." if not dubbel else f"{len(dubbel)} dubbele naam/namen.")
sys.exit(1 if dubbel else 0)
