@echo off
cd /d C:\Users\USER\Desktop\AI-Commute-Simulator-v2
"C:\Program Files\nodejs\node.exe" node_modules\vite\bin\vite.js --configLoader runner --host 127.0.0.1 --port 4173 > artifacts\vite-qa.out.log 2> artifacts\vite-qa.err.log
