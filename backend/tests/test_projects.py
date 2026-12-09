"""Tests for Project workspace endpoints."""
import pytest
from httpx import AsyncClient


@pytest.mark.asyncio
async def test_create_and_get_project(client: AsyncClient, auth_headers: dict):
    payload = {
        "name": "Cloud Native Billing Platform",
        "description": "Multi-tenant subscription and invoicing system with Stripe sync.",
        "business_domain": "FinTech / SaaS",
        "objectives": "Automate invoice generation and reduce reconciliation errors by 90%.",
    }
    response = await client.post("/api/projects", json=payload, headers=auth_headers)
    assert response.status_code == 201
    project = response.json()
    assert project["name"] == payload["name"]
    assert project["business_domain"] == payload["business_domain"]
    assert project["workflow_stage"] == "requirements"
    project_id = project["id"]

    # Retrieve project detail
    get_res = await client.get(f"/api/projects/{project_id}", headers=auth_headers)
    assert get_res.status_code == 200
    assert get_res.json()["id"] == project_id


@pytest.mark.asyncio
async def test_list_projects(client: AsyncClient, auth_headers: dict):
    # Create two projects
    for i in range(2):
        await client.post(
            "/api/projects",
            json={"name": f"Workspace {i}", "business_domain": "E-Commerce"},
            headers=auth_headers,
        )

    res = await client.get("/api/projects", headers=auth_headers)
    assert res.status_code == 200
    data = res.json()
    assert len(data["projects"]) >= 2
    assert "meta" in data
    assert data["meta"]["total"] >= 2


@pytest.mark.asyncio
async def test_update_workflow_stage(client: AsyncClient, auth_headers: dict):
    create_res = await client.post(
        "/api/projects",
        json={"name": "Pipeline Project"},
        headers=auth_headers,
    )
    project_id = create_res.json()["id"]

    update_res = await client.patch(
        f"/api/projects/{project_id}",
        json={"workflow_stage": "clarification"},
        headers=auth_headers,
    )
    assert update_res.status_code == 200
    assert update_res.json()["workflow_stage"] == "clarification"


@pytest.mark.asyncio
async def test_rename_project_persists(client: AsyncClient, auth_headers: dict):
    created = await client.post(
        "/api/projects",
        json={"name": "Original name", "description": "Keep this description"},
        headers=auth_headers,
    )
    project_id = created.json()["id"]
    renamed = await client.patch(
        f"/api/projects/{project_id}",
        json={"name": "Renamed project"},
        headers=auth_headers,
    )
    assert renamed.status_code == 200
    assert renamed.json()["name"] == "Renamed project"
    assert renamed.json()["description"] == "Keep this description"
    listed = await client.get("/api/projects", headers=auth_headers)
    assert listed.json()["projects"][0]["name"] == "Renamed project"


@pytest.mark.asyncio
async def test_deleted_projects_excluded_from_list_and_totals(client: AsyncClient, auth_headers: dict):
    project_ids = []
    for name in ("Keep project", "Delete project"):
        created = await client.post("/api/projects", json={"name": name}, headers=auth_headers)
        project_ids.append(created.json()["id"])

    deleted = await client.delete(f"/api/projects/{project_ids[1]}", headers=auth_headers)
    assert deleted.status_code == 200
    listed = await client.get("/api/projects?per_page=1", headers=auth_headers)
    assert [p["id"] for p in listed.json()["projects"]] == [project_ids[0]]
    assert listed.json()["meta"]["total"] == 1
    assert listed.json()["meta"]["pages"] == 1

    # Deletion keeps the existing soft-delete behavior.
    deleted_list = await client.get("/api/projects?status=deleted", headers=auth_headers)
    assert [p["id"] for p in deleted_list.json()["projects"]] == [project_ids[1]]


@pytest.mark.asyncio
async def test_project_actions_reject_other_owners(client: AsyncClient, auth_headers: dict, db_session):
    from app.models import Project, User
    from app.utils.security import hash_password

    other_user = User(
        email="other@example.com", username="other", hashed_password=hash_password("Password123!")
    )
    db_session.add(other_user)
    await db_session.flush()
    project = Project(owner_id=other_user.id, name="Other user's project")
    db_session.add(project)
    await db_session.commit()

    renamed = await client.patch(
        f"/api/projects/{project.id}", json={"name": "Changed"}, headers=auth_headers
    )
    assert renamed.status_code == 404
    deleted = await client.delete(f"/api/projects/{project.id}", headers=auth_headers)
    assert deleted.status_code == 404
