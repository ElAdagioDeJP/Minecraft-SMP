"""Crea fixtures temporales locales (audit + invitaciones) para QA sin tocar el VPS.
Uso: python tests/seed_local.py [directorio]  (default: %TEMP%\\venecoland-monitor-test)
Imprime KEY=valor de las rutas/token para exportar al entorno del servidor local.
"""
import json
import os
import sqlite3
import sys
import time

OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.environ.get("TEMP", "."), "venecoland-monitor-test")
os.makedirs(OUT, exist_ok=True)
now = int(time.time())
staff_token = "qa-staff-token-123"

# --- audit.sqlite ---
audit_path = os.path.join(OUT, "audit.sqlite")
for suffix in ("", "-wal", "-shm"):
    p = audit_path + suffix
    if os.path.exists(p):
        os.remove(p)
c = sqlite3.connect(audit_path)
c.executescript(
    """
    CREATE TABLE players (name TEXT PRIMARY KEY, first_seen_ts INTEGER, last_seen_ts INTEGER, last_left_ts INTEGER, total_seconds INTEGER, online INTEGER);
    CREATE TABLE sessions (id INTEGER PRIMARY KEY AUTOINCREMENT, player TEXT, join_ts INTEGER, leave_ts INTEGER, seconds INTEGER, open INTEGER);
    CREATE TABLE deaths (id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER, victim TEXT, message TEXT, killer_player TEXT, killer_mob TEXT, weapon TEXT);
    CREATE TABLE chat (id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER, player TEXT, message TEXT);
    CREATE TABLE advancements (id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER, player TEXT, kind TEXT, advancement TEXT);
    CREATE TABLE warns (id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER, player TEXT, reason TEXT, active INTEGER, review INTEGER, annulled_ts INTEGER);
    """
)
c.executemany(
    "INSERT INTO players VALUES (?,?,?,?,?,?)",
    [
        ("Steve", now - 3 * 86400, now - 30, None, 91200, 1),
        ("Alex", now - 15 * 86400, now - 7200, now - 7200, 210600, 0),
        ("Kratos", now - 16 * 86400, now - 2 * 86400, now - 2 * 86400, 3600, 0),
    ],
)
c.executemany(
    "INSERT INTO sessions (player, join_ts, leave_ts, seconds, open) VALUES (?,?,?,?,?)",
    [
        ("Steve", now - 5400, None, None, 1),
        ("Steve", now - 3 * 86400, now - 3 * 86400 + 5400, 5400, 0),
        ("Alex", now - 7200, now - 3600, 3600, 0),
        ("Kratos", now - 2 * 86400, now - 2 * 86400 + 3600, 3600, 0),
    ],
)
c.executemany(
    "INSERT INTO deaths (ts, victim, message, killer_player, killer_mob, weapon) VALUES (?,?,?,?,?,?)",
    [
        (now - 600, "Kratos", "Kratos was slain by Alex", "Alex", None, "Diamond Sword"),
        (now - 1800, "Steve", "Steve was shot by Skeleton using [Bow]", None, "Skeleton", "Bow"),
        (now - 4200, "Alex", "Alex fell from a high place", None, None, None),
        (now - 9000, "Steve", "Steve was slain by Alex", "Alex", None, None),
        (now - 12000, "Kratos", "Kratos was slain by Steve", "Steve", None, "Iron Sword"),
    ],
)
c.executemany(
    "INSERT INTO advancements (ts, player, kind, advancement) VALUES (?,?,?,?)",
    [
        (now - 400, "Steve", "made the advancement", "Stone Age"),
        (now - 3000, "Alex", "completed the challenge", "Sky's the Limit"),
        (now - 5000, "Steve", "reached the goal", "Hot Stuff"),
    ],
)
c.executemany("INSERT INTO chat (ts, player, message) VALUES (?,?,?)", [(now - 100, "Steve", "hola"), (now - 90, "Alex", "que tal")])
c.commit()
c.close()

# --- applications.sqlite (invitaciones) ---
invite_dir = os.path.join(OUT, "invite")
os.makedirs(invite_dir, exist_ok=True)
inv_path = os.path.join(invite_dir, "applications.sqlite")
for suffix in ("", "-wal", "-shm"):
    p = inv_path + suffix
    if os.path.exists(p):
        os.remove(p)
c = sqlite3.connect(inv_path)
c.execute(
    """CREATE TABLE applications (
         id INTEGER PRIMARY KEY AUTOINCREMENT, created_ts INTEGER NOT NULL,
         name TEXT NOT NULL, mc_nick TEXT NOT NULL, discord TEXT NOT NULL,
         age TEXT, country TEXT, prank_level INTEGER NOT NULL,
         answers_json TEXT NOT NULL, hours_week TEXT,
         accept_rules INTEGER NOT NULL DEFAULT 0,
         status TEXT NOT NULL DEFAULT 'pending',
         admin_notes TEXT, reviewed_ts INTEGER, ip_hash TEXT, phone TEXT)"""
)
apps = [
    (now - 3600, "Maria QA", "MariaCraft", "maria#qa", "24", "Venezuela", 2,
     json.dumps({"about": "Soy tranquila y constructora.", "play": "Construir y ayudar.", "build": "Una ciudad flotante.", "ideas": "Torneos de pesca.", "prank_why": "Bromas creativas.", "how_found": "Un amigo.", "anything": "", "accept_contact": True, "waiver_ack": False}, ensure_ascii=False),
     "6-10", 1, "pending", None, None, "hash-qa-1"),
    (now - 9000, "Luis QA", "LuisGG", "luis#qa", "19", "Colombia", 5,
     json.dumps({"about": "Jugador tecnico.", "play": "Redstone y eventos.", "build": "Granja de hierro.", "ideas": "Guerra con reglas.", "prank_why": "Acepto el waiver EC4.", "how_found": "Discord.", "anything": "Con cuidado.", "accept_contact": True, "waiver_ack": True}, ensure_ascii=False),
     "10+", 1, "accepted", "Buena vibra QA", now - 8000, "hash-qa-2"),
]
# phone: la primera con teléfono normalizado, la segunda null (filas antiguas)
apps_with_phone = [
    (*apps[0], "0412-1234567"),
    (*apps[1], None),
]
c.executemany(
    "INSERT INTO applications (created_ts,name,mc_nick,discord,age,country,prank_level,answers_json,hours_week,accept_rules,status,admin_notes,reviewed_ts,ip_hash,phone) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
    apps_with_phone,
)
c.commit()
c.close()

req_token_path = os.path.join(OUT, "requests_token.txt")
with open(req_token_path, "w", encoding="utf-8") as f:
    f.write(staff_token + "\n")
invite_token_path = os.path.join(invite_dir, "admin_token.txt")
with open(invite_token_path, "w", encoding="utf-8") as f:
    f.write("qa-invite-admin-token\n")

print(f"AUDIT_DB={audit_path}")
print(f"INVITE_DB={inv_path}")
print(f"INVITE_TOKEN_FILE={invite_token_path}")
print(f"REQUESTS_TOKEN_FILE={req_token_path}")
print(f"STAFF_TOKEN={staff_token}")
print(f"OUT_DIR={OUT}")
