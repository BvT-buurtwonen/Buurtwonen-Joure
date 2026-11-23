"""Maakt een .dat-updatebestand van de Apps Script-projectmap.
Gebruik: python3 maak_update.py <projectmap> <uitvoermap> [minimale_versie]
Versie en wijzigingen komen uit Versie.gs (VERSIE en VERSIEGESCHIEDENIS[0])."""
import sys, os, json, hashlib, subprocess

map_, uit = sys.argv[1], sys.argv[2]
minimaal = sys.argv[3] if len(sys.argv) > 3 else None
info = json.loads(subprocess.check_output(["node", "-e", f"""
const fs=require('fs');const src=fs.readFileSync({json.dumps(os.path.join(map_, 'Versie.gs'))},'utf8');
const f=new Function(src+';return {{versie:VERSIE,g:VERSIEGESCHIEDENIS[0]}};');const r=f();
if(r.g.versie!==r.versie)throw new Error('VERSIEGESCHIEDENIS[0] hoort bij '+r.g.versie+', VERSIE is '+r.versie);
console.log(JSON.stringify(r));"""]))
volgorde = ["appsscript.json", "Update.gs", "Versie.gs", "Code.gs"]
namen = volgorde + sorted(n for n in os.listdir(map_) if n not in volgorde and n.endswith((".gs", ".html")))
bestanden = []
for n in namen:
    stam, ext = os.path.splitext(n)
    soort = {".json": "JSON", ".gs": "SERVER_JS", ".html": "HTML"}[ext]
    bestanden.append({"name": stam, "type": soort, "source": open(os.path.join(map_, n), encoding="utf-8").read()})
dubbel = sorted({b["name"] for b in bestanden if [x["name"] for x in bestanden].count(b["name"]) > 1})
if dubbel: raise SystemExit("Apps Script staat geen dubbele bestandsnamen toe: " + ", ".join(dubbel))
bestanden_json = json.dumps(bestanden, ensure_ascii=False, separators=(",", ":"))
pakket = {
    "product": "buurtwonen-joure",
    "versie": info["versie"],
    "datum": info["g"]["datum"],
    "minimaleVersie": minimaal,
    "wijzigingen": info["g"]["wijzigingen"],
    "controlegetal": hashlib.sha256(bestanden_json.encode("utf-8")).hexdigest(),
    "bestanden": bestanden,
}
if not minimaal: del pakket["minimaleVersie"]
pad = os.path.join(uit, f"BuurtwonenJoure-update-{info['versie']}.dat")
os.makedirs(uit, exist_ok=True)
with open(pad, "w", encoding="utf-8", newline="\n") as f:
    tekst = json.dumps(pakket, ensure_ascii=False, separators=(",", ":"))
    assert tekst.endswith('"bestanden":' + bestanden_json + "}")  # bestanden als laatste sleutel: controlegetal is ook in PowerShell na te rekenen
    f.write("BUURTWONEN-JOURE-UPDATE 1\n" + tekst)
print(pad, len(bestanden), "bestanden")
