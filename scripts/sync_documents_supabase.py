import os
import json
import sqlite3
import psycopg2
from dotenv import load_dotenv

load_dotenv()

def sync():
    database_url = os.getenv("DATABASE_URL")
    if not database_url:
        print("DATABASE_URL not found")
        return

    pg_conn = psycopg2.connect(database_url)
    cur = pg_conn.cursor()

    sq_conn = sqlite3.connect("./backend/data/documents.db")
    sq_conn.row_factory = sqlite3.Row
    rows = sq_conn.execute("SELECT * FROM documents").fetchall()
    print(f"Syncing {len(rows)} documents to Supabase PostgreSQL...")

    for r in rows:
        d = dict(r)
        ocr = json.loads(d["ocrData"]) if d["ocrData"] else {}
        query = """
            INSERT INTO documents (
                id, "slNo", "wellId", location, "uploadedAt", status,
                remarks, depth, date, solution, "fileType", "fileName",
                "fileSize", "fileUrl", confidence, "ocrData", "fileHash"
            ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
            ON CONFLICT (id) DO UPDATE SET
                "slNo" = EXCLUDED."slNo",
                "wellId" = EXCLUDED."wellId",
                location = EXCLUDED.location,
                "uploadedAt" = EXCLUDED."uploadedAt",
                status = EXCLUDED.status,
                remarks = EXCLUDED.remarks,
                depth = EXCLUDED.depth,
                date = EXCLUDED.date,
                solution = EXCLUDED.solution,
                "fileType" = EXCLUDED."fileType",
                "fileName" = EXCLUDED."fileName",
                "fileSize" = EXCLUDED."fileSize",
                "fileUrl" = EXCLUDED."fileUrl",
                confidence = EXCLUDED.confidence,
                "ocrData" = EXCLUDED."ocrData",
                "fileHash" = EXCLUDED."fileHash";
        """
        cur.execute(query, (
            d["id"], d["slNo"], d["wellId"], d["location"], d["uploadedAt"], d["status"],
            d["remarks"], d["depth"], d["date"], d["solution"], d["fileType"], d["fileName"],
            d["fileSize"], d["fileUrl"], d["confidence"], json.dumps(ocr), d["fileHash"]
        ))

    pg_conn.commit()
    print(f"Successfully synced {len(rows)} documents to Supabase PostgreSQL!")

    # Verify
    cur.execute('SELECT COUNT(*) FROM documents;')
    res = cur.fetchone()
    count = res[0] if res else 0
    print("Total rows in Supabase documents table:", count)
    cur.close()
    pg_conn.close()

if __name__ == "__main__":
    sync()
