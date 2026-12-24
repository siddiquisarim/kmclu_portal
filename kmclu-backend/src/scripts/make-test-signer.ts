// Creates a SELF-SIGNED .p12 for testing certificate signing on a dev machine.
// Do not use it in production: viewers show "validity unknown" for it.
// Production uses the university's Class 3 Document Signer certificate.
//
//   npm run cert:test-signer -- <password> [output.p12]
//   (default output: ./secrets/test-signer.p12)

import fs from "node:fs";
import path from "node:path";
import forge from "node-forge";

const password = process.argv[2];
const out = path.resolve(process.argv[3] ?? "secrets/test-signer.p12");
if (!password || password.length < 8) {
  console.error("Usage: npm run cert:test-signer -- <password of at least 8 characters> [output.p12]");
  process.exit(1);
}

const keys = forge.pki.rsa.generateKeyPair(2048);
const cert = forge.pki.createCertificate();
cert.publicKey = keys.publicKey;
cert.serialNumber = "01" + forge.util.bytesToHex(forge.random.getBytesSync(8));
cert.validity.notBefore = new Date();
cert.validity.notAfter = new Date(Date.now() + 2 * 365 * 24 * 3600 * 1000);
const subject = [
  { name: "commonName", value: "KMCLU Test Document Signer (NOT FOR PRODUCTION)" },
  { name: "organizationName", value: "KMCLU TEST" },
  { name: "localityName", value: "Lucknow" },
  { name: "stateOrProvinceName", value: "Uttar Pradesh" },
  { name: "countryName", value: "IN" },
];
cert.setSubject(subject);
cert.setIssuer(subject);
cert.setExtensions([
  { name: "basicConstraints", cA: false },
  { name: "keyUsage", digitalSignature: true, nonRepudiation: true },
]);
cert.sign(keys.privateKey, forge.md.sha256.create());

const p12 = forge.pkcs12.toPkcs12Asn1(keys.privateKey, [cert], password, { algorithm: "3des" });
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, Buffer.from(forge.asn1.toDer(p12).getBytes(), "binary"), { mode: 0o600 });
console.log(`Test signing certificate written to ${out}`);
console.log("Set in .env:");
console.log(`  CERT_SIGN_P12=${out}`);
console.log("  CERT_SIGN_P12_PASSWORD=<the password you just used>");
