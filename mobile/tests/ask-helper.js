// Maestro runs this on the machine and not on the phone. Needs: WHAT, an address of helper.mjs like "web?do=look".
const answer = http.get(`http://localhost:3002/${WHAT}`);
if (!answer.ok) throw new Error(answer.body);
output.answer = answer.body;
