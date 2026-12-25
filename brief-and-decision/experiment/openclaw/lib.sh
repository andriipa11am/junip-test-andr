# Helpers shared by the run scripts. Run inside the container (see README.md).
HERE=/work/brief-and-decision/experiment/openclaw
quiet() { grep -v -E '^\[|^20[0-9][0-9]-' | cut -c1-600; }
# say <session> <text>          one turn, message given inline
say()  { echo "\$ openclaw agent --local --agent main --session-key $1 -m '$2'"; timeout 150 openclaw agent --local --agent main --session-key "$1" -m "$2" 2>&1 | quiet; echo; }
# sayf <session> <file>         one turn, message read from a file (shown as a comment)
sayf() { echo "\$ openclaw agent --local --agent main --session-key $1 --message-file $2   # $(cat "$HERE/$2")"; timeout 150 openclaw agent --local --agent main --session-key "$1" --message-file "$HERE/$2" 2>&1 | quiet; echo; }
last_request() { tail -1 /tmp/model-requests.jsonl | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const j=JSON.parse(s);console.log("tools offered to the model:",j.tools.join(", "));for(const m of j.messages.slice(2))console.log("  ",m.role.padEnd(9),JSON.stringify(m.tool_calls?m.tool_calls:m.text.slice(0,170)))})'; }
