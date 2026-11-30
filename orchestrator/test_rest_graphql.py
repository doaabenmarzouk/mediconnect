from clients.graphql_client import GraphQLClient
from clients.rest_client import RestClient

rest = RestClient()
graphql = GraphQLClient()

print("1) Réservation d'urgence (REST)")
urgence = rest.reserver_urgence("12345678", "Tachycardie sévère : 158 bpm", "CRITIQUE")
print(urgence)

print("2) Création de la fiche (GraphQL)")
fiche = graphql.creer_fiche(
    patient_id="12345678",
    alerte="Tachycardie sévère : 158 bpm",
    medecin=urgence["medecin"]["nom"],
    rendez_vous_id=urgence["rendez_vous_id"],
    arrivee_minutes=urgence["arrivee_estimee_minutes"],
    droits_ouverts=True,
    taux=80,
)
print(fiche)