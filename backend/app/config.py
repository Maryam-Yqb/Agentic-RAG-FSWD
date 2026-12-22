from pydantic_settings import BaseSettings

class Settings(BaseSettings):
    groq_api_key: str
    groq_model: str = "llama-3.1-70b-versatile"
    jwt_secret: str = "dev-secret-change-me"
    jwt_expire_minutes: int = 1440
    max_retries: int = 3
    chroma_dir: str = "./data/chroma_db"
    bm25_index_path: str = "./data/bm25_index.pkl"
    database_url: str = "sqlite:///./data/app.db"

    class Config:
        env_file = ".env"

settings = Settings()
