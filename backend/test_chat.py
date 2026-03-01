import json
import urllib.request
import uuid
import datetime

resume_id = str(uuid.uuid4())

payload = {
    "resume_id": resume_id,
    "user_message": "Hi, I want to build my resume.",
    "active_section": "contact",
    "local_updated_at": datetime.datetime.now().isoformat(),
    "client_version_number": 0
}

req = urllib.request.Request(
    "http://127.0.0.1:8000/api/chat/message/test",
    data=json.dumps(payload).encode('utf-8'),
    headers={
        "Content-Type": "application/json",
        "x-dev-login-email": "test@example.com",
        "x-dev-login-name": "Test User"
    }
)

try:
    with urllib.request.urlopen(req) as response:
        result = json.loads(response.read().decode())
        print(json.dumps(result, indent=2))
except Exception as e:
    print(e)
