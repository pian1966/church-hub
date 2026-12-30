#!/bin/bash
# TRIAL ONLY (the read of pull request 806). NEVER FOR MAIN. The probe blocks, asked of the live rules lab without a sign-in: 404 = allowed
# (there is no such record), 403 = refused. No key, nothing written. Prints codes only.
B='https://firestore.googleapis.com/v1/projects/church-trellis-rules-lab/databases/(default)/documents/zzprobe/r'
one() { curl -s -m 30 -o /tmp/p.json -w '%{http_code}' "$B/$1/x"; }
st() { node -e 'try{const j=JSON.parse(require("fs").readFileSync("/tmp/p.json","utf8"));console.log(((j.error&&j.error.status)||"OK")+" "+String((j.error&&j.error.message)||"").replace(/[^A-Za-z ().]/g," ").slice(0,90))}catch(e){console.log("?")}'; }
for i in $(seq 1 24); do a=$(one t00); sa=$(st); b=$(one t01); sb=$(st); echo "PL wait $i: t00 $a $sa | t01 $b $sb"; case "$a$sa" in 404NOT_FOUND*Document*) [ "$b" = 403 ] && break ;; esac; sleep 15; done
for round in 1 2; do
  for t in $(node -e 'console.log(JSON.parse(require("fs").readFileSync("tests/trial/probes.json","utf8")).map(p=>p[0]).join(" "))'); do c=$(one $t); echo "PL round $round $t $c $(st)"; done
  sleep 20
done
