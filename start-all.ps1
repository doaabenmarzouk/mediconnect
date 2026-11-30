$root = $PSScriptRoot

function Demarrer($titre, $dossier, $commande) {
    Start-Process powershell -ArgumentList "-NoExit", "-Command",
        "`$host.UI.RawUI.WindowTitle='$titre'; Set-Location '$root\$dossier'; $commande"
}

Demarrer "SOAP 8081"          "services\soap-dossier"          ".\mvnw.cmd spring-boot:run"
Demarrer "REST 8082"          "services\rest-portail"          ".\.venv\Scripts\python.exe -m uvicorn main:app --port 8082"
Demarrer "GraphQL 8083"       "services\graphql-dashboard"     ".\.venv\Scripts\python.exe -m uvicorn main:app --port 8083"
Demarrer "gRPC 50051"         "services\grpc-telemetrie"       ".\.venv\Scripts\python.exe server.py"
Start-Sleep -Seconds 8
Demarrer "Orchestrateur 8084" "orchestrator"                   ".\.venv\Scripts\python.exe -m uvicorn main:app --port 8084"
Demarrer "Gateway 8090"       "services\api-gateway"           ".\.venv\Scripts\python.exe -m uvicorn app.main:app --port 8090"
Demarrer "Frontend 5173"      "frontend\MediConnect_Frontend"  "npm run dev"