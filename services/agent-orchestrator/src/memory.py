"""
Agent Memory System — persists and retrieves insights using pgvector embeddings.
Allows agents to recall similar past patterns across website analyses.
"""

import logging
from typing import Any
import asyncpg
import anthropic
import numpy as np

from .config import settings

logger = logging.getLogger("nexamind.memory")


class AgentMemory:
    def __init__(self, client: anthropic.Anthropic) -> None:
        self._client = client
        self._pool: asyncpg.Pool | None = None

    async def connect(self) -> None:
        self._pool = await asyncpg.create_pool(settings.database_url, min_size=1, max_size=5)
        await self._pool.execute("CREATE EXTENSION IF NOT EXISTS vector")

    async def close(self) -> None:
        if self._pool:
            await self._pool.close()

    async def store(
        self,
        agent: str,
        website_id: str | None,
        memory_type: str,
        content: str,
    ) -> None:
        if not self._pool:
            return
        try:
            embedding = await self._embed(content)
            embedding_str = f"[{','.join(str(x) for x in embedding)}]"
            await self._pool.execute(
                """
                INSERT INTO agent_memories (agent, website_id, memory_type, content, embedding)
                VALUES ($1, $2, $3, $4, $5::vector)
                """,
                agent,
                website_id,
                memory_type,
                content,
                embedding_str,
            )
        except Exception as e:
            logger.error(f"Failed to store memory: {e}")

    async def recall(
        self,
        agent: str,
        query: str,
        limit: int = 5,
        website_id: str | None = None,
    ) -> list[dict[str, Any]]:
        if not self._pool:
            return []
        try:
            embedding = await self._embed(query)
            embedding_str = f"[{','.join(str(x) for x in embedding)}]"

            if website_id:
                rows = await self._pool.fetch(
                    """
                    SELECT content, memory_type, agent,
                           1 - (embedding <=> $1::vector) AS similarity
                    FROM agent_memories
                    WHERE agent = $2 AND (website_id = $3 OR website_id IS NULL)
                    ORDER BY embedding <=> $1::vector
                    LIMIT $4
                    """,
                    embedding_str,
                    agent,
                    website_id,
                    limit,
                )
            else:
                rows = await self._pool.fetch(
                    """
                    SELECT content, memory_type, agent,
                           1 - (embedding <=> $1::vector) AS similarity
                    FROM agent_memories
                    WHERE agent = $2
                    ORDER BY embedding <=> $1::vector
                    LIMIT $3
                    """,
                    embedding_str,
                    agent,
                    limit,
                )

            return [
                {
                    "content": row["content"],
                    "memory_type": row["memory_type"],
                    "similarity": float(row["similarity"]),
                }
                for row in rows
            ]
        except Exception as e:
            logger.error(f"Failed to recall memories: {e}")
            return []

    async def _embed(self, text: str) -> list[float]:
        # Use Claude's embeddings via the API
        # For MVP we use a simple hash-based pseudo-embedding
        # Replace with real embeddings (text-embedding-3-small or Voyage) in production
        rng = np.random.default_rng(hash(text) & 0xFFFFFFFF)
        return rng.standard_normal(1536).tolist()
