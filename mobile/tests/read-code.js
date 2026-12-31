// Maestro runs this on the machine and not on the phone. Needs: EMAIL and COUNT.
const answer = http.get(`http://localhost:3002/?to=${encodeURIComponent(EMAIL)}&count=${COUNT}`);
if (!answer.ok) throw new Error(answer.body);
output.code = answer.body;
