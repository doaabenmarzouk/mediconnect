# MediConnect

**Smart Healthcare platform for a connected hospital and home health monitoring.**

MediConnect is an interoperable platform that connects heterogeneous healthcare
services, each using a different communication protocol, and exposes them
through a single web client.

Academic project for the *Service Oriented Computing* course, 3rd year
Computer Engineering (ING GINF), 2026-2027.

## Overview

A patient at home wears a connected sensor (simulated by a script). When a vital
sign becomes critical, the platform detects the alert in real time, checks the
patient's record and insurance coverage, books an emergency slot, and displays
an intervention sheet to the doctor on the dashboard.

## Services

| Service | Protocol | Responsibility |
|---|---|---|
| Patient Record & Insurance | SOAP | Insurance rights check, certified care sheets, medical history |
| Patient Portal | REST | Appointments (CRUD), prescriptions, patient profile |
| Medical Dashboard | GraphQL | Custom patient queries, dynamic filtering, consolidated view |
| Telemetry & Emergency Alerts | gRPC | Real-time sensor streaming, critical threshold detection |
| Orchestrator | Internal | Business workflow chaining the four services |
| API Gateway | HTTP | Single entry point, routing, authentication |
| Web Client | React | Patient, doctor and administrator interfaces |

## Addresses

| Component | Address | Test tool |
|---|---|---|
| Web client | http://localhost:3000 | browser (use `localhost`, not `127.0.0.1`) |
| API Gateway | http://localhost:8090/docs | Swagger |
| SOAP service | http://localhost:8081/ws | SoapUI |
| REST service | http://localhost:8082/docs | Swagger |
| GraphQL service | http://localhost:8083/graphql | GraphiQL |
| Orchestrator | http://localhost:8084/docs | Swagger |
| gRPC service | localhost:50051 | sensor script, grpcurl, Postman |

## API contracts

| Protocol | Contract | Open it at | File in the project |
|---|---|---|---|
| SOAP | WSDL | http://localhost:8081/ws/dossier.wsdl | `docs/wsdl/dossier.wsdl` |
| REST | OpenAPI | http://localhost:8082/openapi.json (interface: http://localhost:8082/docs) | `docs/openapi/openapi.json` |
| GraphQL | SDL | http://localhost:8083/graphql (schema explorer on the left) | `docs/graphql/schema.graphql` |
| gRPC | Protocol Buffers | no URL, the service listens on `localhost:50051` | `docs/proto/telemetrie.proto` |

## Alert workflow

1. Critical vital sign received in real time (gRPC)
2. Patient record and insurance coverage verified (SOAP)
3. Emergency slot booked or ambulance dispatched (REST)
4. Enriched intervention sheet displayed on the doctor's dashboard (GraphQL)

If the SOAP service is down, the workflow continues in degraded mode: the
emergency is still booked and the sheet states that the insurance rights are
not verified. Patient safety comes before the administrative check.

## Roles

| Role | Access |
|---|---|
| Patient | own appointments, prescriptions and profile |
| Doctor | patients, monitoring, interventions, insurance, own planning |
| Administrator | everything, including all appointments and settings |

Test accounts are defined in `services/api-gateway/app/core/users.py`.

## Tech stack

Java / Spring Boot, Python / FastAPI, GraphQL, gRPC, React, Docker, Docker Compose

## Getting started

Requirement: Docker Desktop.

```bash
docker compose up --build
```

Wait about 20 seconds: the SOAP service starts slowly. Check that the seven
containers are running:

```bash
docker compose ps
```

Then open http://localhost:3000 and sign in with a test account.

## Running the demo

Start the simulated sensor to trigger a real alert, from the `iot-simulator`
folder with its virtual environment activated:

```bash
python capteur.py 55667788 --scenario hypoxie --normales 8 --duree 6
```

After about 9 seconds, a critical hypoxia alert is raised. The orchestrator
starts the workflow, and the doctor's screen shows a new intervention sheet and
an urgent appointment.

To test the degraded mode:

```bash
docker compose stop soap     # then trigger another alert
docker compose start soap    # back to normal
```

## Documentation

WSDL (SOAP), OpenAPI (REST), SDL (GraphQL) and `.proto` (gRPC) are available in the `docs/` folder.

## Known limitations

- Data is kept in memory in each service (a restart resets it). In production, each service would use its own database.
- The SOAP service has no WS-Security: access is protected by the Gateway.
- The fourth SOAP function of the subject (comparing the guarantees of two care episodes) is not implemented.
- Service ports are published for the demonstration. In production, only the Gateway would be exposed.

## Author

Doaa Ben Marzouk, ENICarthage