"""Tests for Traceability, CSV export, validation, and change impact analysis."""
import pytest
from httpx import AsyncClient


@pytest.mark.asyncio
async def test_traceability_and_validation(client: AsyncClient, auth_headers: dict):
    # 1. Create project
    proj_res = await client.post(
        "/api/projects",
        json={"name": "Connected IoT Fleet"},
        headers=auth_headers,
    )
    project_id = proj_res.json()["id"]

    # 2. Add requirements
    req1 = await client.post(
        f"/api/projects/{project_id}/requirements",
        json={
            "title": "Real-time Telemetry Ingestion",
            "description": "Ingest telemetry messages via MQTT at 50,000 events/sec.",
            "category": "functional",
            "priority": "critical",
            "acceptance_criteria": "Given 50k msgs/sec, when published, latency < 100ms.",
        },
        headers=auth_headers,
    )
    req1_id = req1.json()["id"]

    # 3. Get Traceability links (auto-creates links from requirements)
    trace_res = await client.get(
        f"/api/projects/{project_id}/traceability",
        headers=auth_headers,
    )
    assert trace_res.status_code == 200
    links = trace_res.json()
    assert len(links) >= 1
    assert links[0]["req_identifier"] is not None

    # 4. Export CSV
    csv_res = await client.get(
        f"/api/projects/{project_id}/traceability/export",
        headers=auth_headers,
    )
    assert csv_res.status_code == 200
    assert "text/csv" in csv_res.headers.get("content-type", "")
    assert "Requirement ID" in csv_res.text

    # 5. Validate project SDLC state
    val_res = await client.post(
        f"/api/projects/{project_id}/validate",
        headers=auth_headers,
    )
    assert val_res.status_code == 200
    validation = val_res.json()
    assert "valid" in validation
    assert "issues" in validation
    assert "warnings" in validation

    # 6. Analyze change impact
    impact_res = await client.post(
        f"/api/projects/{project_id}/analyze-impact",
        json={
            "requirement_id": req1_id,
            "change_description": "Upgrade ingestion volume from 50k to 250k events/sec with Kafka partitioning.",
            "original_value": "Ingest telemetry messages via MQTT at 50,000 events/sec.",
            "new_value": "Ingest telemetry messages via MQTT at 250,000 events/sec with Kafka partitioning.",
        },
        headers=auth_headers,
    )
    assert impact_res.status_code == 200
    report = impact_res.json()
    assert report["project_id"] == project_id
    assert report["changed_requirement_id"] == req1_id
    assert "impact_analysis" in report
    analysis = report["impact_analysis"]
    assert "risk_level" in analysis
    assert "affected_technical_components" in analysis
