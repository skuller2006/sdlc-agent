# AI-Powered SDLC Specification Agent

> An intelligent, production-ready software engineering platform that transforms unstructured requirements into formal, audit-ready **Business Specification Documents** and **Technical Specification Documents** with bi-directional traceability, change impact analysis, and human-in-the-loop review gates.

---

## Architecture Overview

```
+-------------------------------------------------------------------------+
|                              FRONTEND                                   |
|   React 19 + TypeScript + Vite + Tailwind CSS + TipTap Editor           |
|                                                                         |
|   - Dashboard & KPI Analytics                                           |
|   - Project Workspace & 7-Stage SDLC Pipeline                           |
|   - Interactive Requirement Extraction & Clarification Q&A              |
|   - Real-time WYSIWYG TipTap Document Editor with AI Actions           |
|   - Bi-directional Traceability Matrix & Change Impact Simulator        |
+-------------------------------------------------------------------------+
                                    |
                                    | REST / JSON / Multipart
                                    v
+-------------------------------------------------------------------------+
|                              BACKEND                                    |
|   FastAPI + Async SQLAlchemy 2.0 + Pydantic v2 + Alembic                |
|                                                                         |
|   - /api/v1/auth          : JWT authentication & role-based access      |
|   - /api/v1/projects      : Workspaces & SDLC stage progression         |
|   - /api/v1/requirements  : Text extraction & manual requirement CRUD   |
|   - /api/v1/documents     : Business & Tech spec generation / versions  |
|   - /api/v1/traceability  : Matrix mapping, CSV export, impact analysis |
+-------------------------------------------------------------------------+
            |                                           |
            v                                           v
+-----------------------+                   +-----------------------+
|      POSTGRESQL       |                   |    AI AGENT ENGINE    |
|   Relational Store,   |                   |  OpenAI GPT-4o with   |
|  JSONB, Audit Logs    |                   |  Deterministic Mocks  |
+-----------------------+                   +-----------------------+
```

---

## Key Features

### 1. Requirements Extraction & Ambiguity Detection
- Ingest raw text or upload documents (`.pdf`, `.docx`, `.txt`).
- AI categorizes requirements into:
  - **Functional Requirements**
  - **Non-Functional Requirements** (Performance, Reliability, Security)
  - **Business Rules**
  - **Constraints & Assumptions**
- Identifies ambiguous statements, unquantified adjectives (e.g. "fast", "scalable"), and automatically flags missing acceptance criteria.

### 2. Interactive Clarification Engine
- Generates targeted clarification questions with rationale and suggested answers.
- Allows product managers and business stakeholders to resolve ambiguities prior to formal document generation.

### 3. Business Specification Document Generation
- Comprehensive IEEE 830-style business specification:
  - Executive Summary & Business Objectives
  - Stakeholder Personas & User Stories (Given-When-Then)
  - Scope Boundaries (In-Scope vs. Out-of-Scope)
  - Compliance & Business Constraints
- Human-in-the-loop approval workflow (**Review Gate**) preventing technical divergence.

### 4. Technical Specification Document Generation
- Unlocks once Business Specification is approved:
  - High-level Architectural Overview & System Decomposition
  - Database Entity-Relationship Modeling (PostgreSQL schema)
  - RESTful API Endpoints & Request/Response Contracts
  - Security Architecture (Auth, Encryption, RBAC)
  - Testing Strategy & Deployment / CI-CD Architecture

### 5. TipTap WYSIWYG Editor with AI Copilot
- Rich-text editor with automated autosave.
- Contextual AI inline transformations:
  - *Improve Clarity*
  - *Rewrite Professionally*
  - *Expand Section*
  - *Identify Missing Information*
  - *Suggest Acceptance Criteria*
- Full document versioning with instant restore.

### 6. Bi-directional Traceability & Impact Analysis
- Maps Business Requirements -> Functional Specs -> Architecture Components -> Test Cases.
- Coverage KPI gauges (Full, Partial, Unmapped gaps).
- **Change Impact Blast Radius Simulator**: Predicts affected documentation sections, architecture risks, and regression suites before code modifications occur.
- CSV export for audit compliance.

### 7. Multi-Format Export
- Single-click export to **PDF**, **DOCX** (Word), and **CSV**.

---

## Quickstart Guide

### Option 1: Docker Compose (Recommended)

Run the full stack (PostgreSQL, FastAPI backend, Vite frontend) with a single command:

```bash
docker-compose up --build
```

- **Frontend App**: `http://localhost:5173`
- **Backend API & Swagger Docs**: `http://localhost:8000/api/docs`
- **PostgreSQL Database**: `localhost:5432` (`sdlc_db`)

---

### Option 2: Local Development Setup

#### 1. Backend Setup

```bash
cd backend

# Create virtual environment
uv venv --python 3.12 .venv
.venv\Scripts\activate   # Windows
# source .venv/bin/activate  # macOS / Linux

# Install dependencies
uv pip install -r requirements.txt

# Start backend development server
uvicorn app.main:app --reload --port 8000
```

> **Note on AI Mode**: If `OPENAI_API_KEY` is not provided in your `.env` file, the platform automatically runs in **Deterministic Mock AI Mode**, delivering rich, realistic responses for immediate demonstration without requiring paid API credits.

#### 2. Frontend Setup

```bash
cd frontend

# Install dependencies
npm install

# Start Vite development server
npm run dev
```

Visit `http://localhost:5173` to log in or register a new account.

---

## Running the Automated Test Suite

### Backend Pytest Suite

```bash
cd backend
.venv\Scripts\pytest -v
```

Tests cover:
- Authentication & JWT security
- Project workspaces and workflow transitions
- Requirement parsing and categorization
- Business & Technical spec lifecycle and approval gates
- Bi-directional traceability links and change impact analysis

### Frontend Verification

```bash
cd frontend
npm run build
```

Validates complete TypeScript type safety and production asset compilation.

---

## Environment Variables Configuration

Copy `.env.example` to `.env`:

```ini
# Application
APP_ENV=development
LOG_LEVEL=INFO

# Database
DATABASE_URL=postgresql+asyncpg://sdlc_user:sdlc_pass@localhost:5432/sdlc_db

# JWT Security
SECRET_KEY=change-this-in-production-to-a-random-32-byte-hex
ACCESS_TOKEN_EXPIRE_MINUTES=1440

# OpenAI (Leave empty for deterministic mock mode)
OPENAI_API_KEY=
OPENAI_MODEL=gpt-4o

# CORS
CORS_ORIGINS=["http://localhost:5173","http://localhost:3000"]
```

---

## License

MIT License. See [LICENSE](file:///c:/Users/julur/OneDrive/Desktop/sdlc-agent/LICENSE) for details.