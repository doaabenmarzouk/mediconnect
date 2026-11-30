from clients.soap_client import SoapClient

soap = SoapClient()

print("Patient assuré, acte K50 :")
print(soap.verifier_droits("12345678", "K50"))

print("Patient inconnu :")
print(soap.verifier_droits("99999999", "C"))