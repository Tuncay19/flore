from pathlib import Path

from dotenv import load_dotenv

# .env faylındakı dəyərləri (SECRET_KEY, GOOGLE_CLIENT_ID) yükləyir
load_dotenv(Path(__file__).resolve().parents[1] / ".env")
