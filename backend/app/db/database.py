from collections.abc import AsyncGenerator

from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.config import get_settings
from app.db.models import Base, Topic

settings = get_settings()

engine = create_async_engine(
    settings.database_url,
    echo=False,
    future=True,
)

AsyncSessionLocal = async_sessionmaker(
    bind=engine,
    class_=AsyncSession,
    expire_on_commit=False,
    autoflush=False,
)


async def init_db() -> None:
    """Create database tables, apply lightweight SQLite migrations, and seed default topics."""
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
        # Ensure newer columns exist on pre-existing SQLite databases without losing data
        cols_result = await conn.execute(text("PRAGMA table_info(mentions)"))
        existing_cols = {row[1] for row in cols_result.fetchall()}
        if "summary" not in existing_cols:
            await conn.execute(
                text("ALTER TABLE mentions ADD COLUMN summary TEXT NOT NULL DEFAULT ''")
            )
        if "matched_terms_json" not in existing_cols:
            await conn.execute(
                text(
                    "ALTER TABLE mentions ADD COLUMN matched_terms_json TEXT NOT NULL DEFAULT '[]'"
                )
            )

    async with AsyncSessionLocal() as session:
        existing_result = await session.execute(select(Topic.name))
        existing_names = {name.lower() for name in existing_result.scalars().all()}
        added = False
        for topic_name in settings.default_topic_list:
            if topic_name.lower() not in existing_names:
                session.add(Topic(name=topic_name, active=True))
                existing_names.add(topic_name.lower())
                added = True
        if added:
            await session.commit()


async def get_db() -> AsyncGenerator[AsyncSession, None]:
    async with AsyncSessionLocal() as session:
        yield session
