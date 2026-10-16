"""Tests for Business & Technical Specification Document generation, versioning, and approval."""
import pytest
from httpx import AsyncClient


@pytest.mark.asyncio
async def test_business_and_technical_spec_lifecycle(client: AsyncClient, auth_headers: dict):
    # 1. Create project
    proj_res = await client.post(
        "/api/projects",
        json={"name": "Enterprise Healthcare CRM", "business_domain": "Healthcare"},
        headers=auth_headers,
    )
    project_id = proj_res.json()["id"]

    # 2. Add an initial requirement
    await client.post(
        f"/api/projects/{project_id}/requirements",
        json={
            "title": "HIPAA Patient Record Access",
            "description": "Doctors and nurses must view electronic health records with immutable audit logs.",
            "category": "functional",
            "priority": "critical",
        },
        headers=auth_headers,
    )

    # 3. Generate Business Specification Document
    biz_res = await client.post(
        f"/api/projects/{project_id}/business-spec/generate",
        headers=auth_headers,
    )
    assert biz_res.status_code == 200
    biz_doc = biz_res.json()
    assert biz_doc["doc_type"] == "business_spec"
    assert biz_doc["status"] in ["draft", "processing"]
    biz_doc_id = biz_doc["id"]

    # 4. Approve Business Spec
    approve_res = await client.post(
        f"/api/documents/{biz_doc_id}/approve",
        json={"comments": "Approved by Product Owner."},
        headers=auth_headers,
    )
    assert approve_res.status_code == 200
    assert approve_res.json()["status"] == "approved"

    # 5. Generate Technical Specification Document
    tech_res = await client.post(
        f"/api/projects/{project_id}/technical-spec/generate",
        headers=auth_headers,
    )
    assert tech_res.status_code == 200
    tech_doc = tech_res.json()
    assert tech_doc["doc_type"] == "technical_spec"
    assert tech_doc["status"] in ["draft", "processing"]

    # 6. Check Document Versions
    versions_res = await client.get(
        f"/api/documents/{biz_doc_id}/versions",
        headers=auth_headers,
    )
    assert versions_res.status_code == 200
    assert len(versions_res.json()) >= 1
