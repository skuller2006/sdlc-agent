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
