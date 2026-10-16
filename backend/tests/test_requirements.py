"""Tests for Requirement analysis and clarification endpoints."""
import pytest
from httpx import AsyncClient


@pytest.mark.asyncio
async def test_analyze_unstructured_text(client: AsyncClient, auth_headers: dict):
    # 1. Create project
    proj_res = await client.post(
        "/api/projects",
        json={"name": "Logistics Route Optimization"},
        headers=auth_headers,
    )
    project_id = proj_res.json()["id"]

    # 2. Analyze raw requirements text (uses AI provider mock mode)
    raw_text = """
    We need a dispatch system where drivers can view their assigned route on a mobile device.
    The system must calculate estimated arrival times updated every 60 seconds.
    All GPS coordinates must be encrypted at rest and in transit.
    The system should support 5,000 concurrent active drivers.
    """
    res = await client.post(
        f"/api/projects/{project_id}/requirements/analyze",
        json={"raw_text": raw_text},
        headers=auth_headers,
    )
    assert res.status_code == 200
    data = res.json()
    assert "requirements" in data
    assert len(data["requirements"]) > 0

    first_req = data["requirements"][0]
    assert "req_id" in first_req
    assert "category" in first_req
    assert first_req["category"] in ["functional", "non_functional", "business_rule", "constraint", "security"]


@pytest.mark.asyncio
async def test_manual_requirement_crud(client: AsyncClient, auth_headers: dict):
    proj_res = await client.post(
        "/api/projects",
        json={"name": "Inventory App"},
        headers=auth_headers,
    )
    project_id = proj_res.json()["id"]

    # Create requirement
    req_payload = {
        "title": "Low Stock Automated Alerts",
        "description": "Trigger an email to the procurement manager when stock drops below minimum safety threshold.",
        "category": "functional",
        "priority": "high",
        "acceptance_criteria": "Given item stock <= threshold, when hourly check runs, an alert is sent within 5 seconds.",
    }
    create_res = await client.post(
        f"/api/projects/{project_id}/requirements",
        json=req_payload,
        headers=auth_headers,
    )
    assert create_res.status_code == 201
    req = create_res.json()
    req_id = req["id"]
    assert req["title"] == req_payload["title"]

    # Update requirement status
    patch_res = await client.patch(
        f"/api/requirements/{req_id}",
        json={"status": "confirmed"},
        headers=auth_headers,
    )
    assert patch_res.status_code == 200
    assert patch_res.json()["status"] == "confirmed"


@pytest.mark.asyncio
async def test_generate_and_answer_clarifications(client: AsyncClient, auth_headers: dict):
    proj_res = await client.post(
        "/api/projects",
        json={"name": "Payment Gateway"},
        headers=auth_headers,
    )
    project_id = proj_res.json()["id"]

    # Generate clarifications
    gen_res = await client.post(
        f"/api/projects/{project_id}/clarifications/generate",
        headers=auth_headers,
    )
    assert gen_res.status_code == 200
    questions = gen_res.json()
    assert len(questions) > 0

    q_id = questions[0]["id"]
    # Answer clarification
    ans_res = await client.post(
        f"/api/clarifications/{q_id}/answer",
        json={"answer": "We will only support PCI-DSS compliant tokenized card vaults."},
        headers=auth_headers,
    )
    assert ans_res.status_code == 200
    assert ans_res.json()["status"] == "answered"
    assert "tokenized" in ans_res.json()["answer"]

    # Apply clarifications to requirements
    apply_res = await client.post(
        f"/api/projects/{project_id}/clarifications/apply-to-requirements",
        headers=auth_headers,
    )
    assert apply_res.status_code == 200
    apply_data = apply_res.json()
    assert "Applied" in apply_data["message"]


@pytest.mark.asyncio
async def test_requirement_deletion_and_documents(client: AsyncClient, auth_headers: dict):
    proj_res = await client.post(
        "/api/projects",
        json={"name": "Doc Management System"},
        headers=auth_headers,
    )
    project_id = proj_res.json()["id"]

    # 1. Create requirement
    req_res = await client.post(
        f"/api/projects/{project_id}/requirements",
        json={"title": "To be deleted", "description": "Temporary requirement"},
        headers=auth_headers,
    )
    assert req_res.status_code == 201
    req_id = req_res.json()["id"]

    # 2. Delete requirement
    del_res = await client.delete(
        f"/api/requirements/{req_id}",
        headers=auth_headers,
    )
    assert del_res.status_code == 200
    assert del_res.json()["message"] == "Requirement deleted successfully"

    # Verify requirement is gone
    list_res = await client.get(
        f"/api/projects/{project_id}/requirements",
        headers=auth_headers,
    )
    assert len(list_res.json()) == 0

    # 3. List documents for project
    doc_res = await client.get(
        f"/api/projects/{project_id}/documents",
        headers=auth_headers,
    )
    assert doc_res.status_code == 200
    assert isinstance(doc_res.json(), list)

