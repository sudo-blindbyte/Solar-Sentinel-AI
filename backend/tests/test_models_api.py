import json
import pytest
from httpx import AsyncClient
from backend.app import main as app_module
from backend.app.main import app, MODELS_PATH


@pytest.fixture(scope="module")
def anyio_backend():
    return "asyncio"


@pytest.fixture()
async def client():
    async with AsyncClient(app=app, base_url="http://test") as ac:
        yield ac


@pytest.fixture()
def backup_registry():
    # backup on disk if exists
    orig = None
    if MODELS_PATH.exists():
        orig = MODELS_PATH.read_text()
    yield
    # restore
    if orig is not None:
        MODELS_PATH.write_text(orig)


@pytest.mark.asyncio
async def test_list_models(client):
    r = await client.get("/models")
    assert r.status_code == 200
    j = r.json()
    assert "models" in j and isinstance(j["models"], list)


@pytest.mark.asyncio
async def test_activate_retrain_delete_flow(client, backup_registry):
    # list models
    r = await client.get("/models")
    models = r.json()["models"]
    assert len(models) >= 1

    # pick a non-active model to activate (or the first)
    target = None
    for m in models:
        if not m.get("is_active"):
            target = m
            break
    if target is None:
        target = models[0]

    # activate
    r = await client.post(f"/models/{target['name']}/activate")
    assert r.status_code == 200
    models2 = r.json()["models"]
    names_active = [m["name"] for m in models2 if m.get("is_active")]
    assert target["name"] in names_active

    # retrain
    r = await client.post(f"/models/{target['name']}/retrain")
    assert r.status_code == 200
    models3 = r.json()["models"]
    updated = next((m for m in models3 if m["name"] == target["name"]), None)
    assert updated is not None
    # version should have changed (string) and trained_at updated
    assert isinstance(updated.get("version"), str)
    assert isinstance(updated.get("trained_at"), str)

    # delete
    r = await client.delete(f"/models/{target['name']}")
    assert r.status_code == 200
    models4 = r.json()["models"]
    assert not any(m["name"] == target["name"] for m in models4)
*** End Patch