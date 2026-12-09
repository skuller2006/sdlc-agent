# AI-Powered SDLC Specification Agent

<p align="center">
  <img src="https://img.shields.io/badge/FastAPI-0.115-009688?style=for-the-badge&logo=fastapi&logoColor=white" alt="FastAPI" />
  <img src="https://img.shields.io/badge/React_19-TypeScript-61DAFB?style=for-the-badge&logo=react&logoColor=black" alt="React 19" />
  <img src="https://img.shields.io/badge/PostgreSQL-16-4169E1?style=for-the-badge&logo=postgresql&logoColor=white" alt="PostgreSQL" />
  <img src="https://img.shields.io/badge/OpenAI-GPT--4o-412991?style=for-the-badge&logo=openai&logoColor=white" alt="OpenAI GPT-4o" />
  <img src="https://img.shields.io/badge/Docker-Compose-2496ED?style=for-the-badge&logo=docker&logoColor=white" alt="Docker Compose" />
  <img src="https://img.shields.io/badge/License-MIT-green?style=for-the-badge" alt="License" />
</p>

> An intelligent, production-ready software engineering platform that transforms unstructured requirements into formal, audit-ready **Business Specification Documents** and **Technical Specification Documents** with bi-directional traceability, change impact blast radius analysis, and human-in-the-loop review gates.

---

##  System Architecture

The platform is designed around a decoupled, modular architecture connecting a modern single-page frontend, a high-throughput asynchronous REST API, a relational storage engine with JSONB versioning, and an autonomous AI agent fleet with deterministic fallback mocks.

<p align="center">
  <img src="docs/images/system-architecture.png" alt="System Architecture Overview" width="100%" />
</p>

### Architecture Stack

* **Frontend (Web Application)**: Built with **React 19**, **TypeScript**, and **Vite** styled with **Tailwind CSS**. Integrates interactive dashboards, visual pipeline steppers, real-time TipTap WYSIWYG rich text document editing, and requirement matrix viewers.
* **Backend (API Server)**: High-performance asynchronous **FastAPI** service using **SQLAlchemy 2.0 (asyncpg)** and **Pydantic v2** validation. Delivers strict data encapsulation, role-based JWT auth, and automated document generation jobs.
* **PostgreSQL (Database)**: Robust persistence layer handling relational schemas, document revision snapshots, JSON AST trees for rich-text representations, full traceability link graphs, and immutable audit logs.
* **AI Agent Engine**: Powered by **OpenAI GPT-4o** with built-in **Deterministic Mock AI Mode** for local testing and CI/CD runs without requiring API credits.

---

##  Multi-Agent Orchestration & Interactions

The system coordinates 6 specialized AI agents across the software development lifecycle. Each agent has dedicated prompts, data contracts, and validation criteria to eliminate hallucinations and enforce engineering standards.

<p align="center">
  <img src="docs/images/agent-interactions.png" alt="Agent Fleet Interactions and Data Flow" width="100%" />
</p>

### Specialized Agent Fleet

| Agent | Module | Role & Responsibilities |
| :--- | :--- | :--- |
| **Requirement Understanding Agent** | [`requirement_agent.py`](backend/app/agents/requirement_agent.py) | Ingests raw text or parsed documents (`.pdf`, `.docx`, `.txt`), isolates individual requirements, assigns sequential `REQ-NNN` identifiers, categorizes items (Functional, Non-Functional, Business Rule, Constraint, Risk), and flags unquantified adjectives or ambiguities. |
| **Clarification Agent** | [`clarification_agent.py`](backend/app/agents/clarification_agent.py) | Reviews extracted requirements and generates prioritized clarification questions with rationale and suggested answers to resolve gaps with stakeholders before documentation begins. |
| **Business Specification Agent** | [`business_spec_agent.py`](backend/app/agents/business_spec_agent.py) | Synthesizes confirmed requirements and Q&A history into an IEEE 830-compliant Business Specification covering executive summaries, user personas, scope boundaries, and acceptance criteria. |
| **Technical Specification Agent** | [`technical_spec_agent.py`](backend/app/agents/technical_spec_agent.py) | **Gated on Business Spec approval.** Translates business logic into high-level system architecture, Mermaid diagrams, PostgreSQL schemas, RESTful API contracts, and security architectures. |
| **Section Copilot Agent** | [`section_agent.py`](backend/app/agents/section_agent.py) | Provides real-time inline transformations within the TipTap editor (*Improve Clarity*, *Rewrite Professionally*, *Expand Section*, *Suggest Acceptance Criteria*). |
| **Change Impact Agent** | [`impact_agent.py`](backend/app/agents/impact_agent.py) | Evaluates requirement deltas and predicts downstream blast radius across business sections, technical components, and traceability matrices to prevent regression. |

---

##  7-Stage SDLC Pipeline & Review Gates

Projects advance through a structured 7-stage workflow enforced by human-in-the-loop review gates:

```
[1. Requirements] ──> [2. Clarification] ──> [3. Business Spec] ──>  Gate 1: Business Approval
                                                                               │
[7. Export] <──  Gate 2: Technical Approval <── [5. Technical Spec] <────────┘
```

1. **Requirements Intake**: Ingest raw project descriptions or upload files (`.pdf`, `.docx`, `.txt`).
2. **Ambiguity Clarification**: Interactive Q&A loop where product owners clarify scope and edge cases.
3. **Business Spec Generation**: AI produces IEEE 830 specification rendered in TipTap.
4. **Business Approval Gate ( Gate 1)**: Human sign-off creates an immutable snapshot. Technical spec generation remains locked until approved.
5. **Technical Spec Generation**: Generates architecture diagrams, database models, and API endpoints.
6. **Technical Approval Gate ( Gate 2)**: Engineering leads review and approve technical architecture.
7. **Traceability & Export**: Bi-directional matrix mapping with single-click PDF, Word, and CSV export.

---

##  Data Model & Entity Architecture

The relational schema provides auditability, versioning, and end-to-end traceability:

```
                      ┌──────────────┐
                      │    users     │
                      └──────┬───────┘
                             │ 1:N
                             ▼
                      ┌──────────────┐
                      │   projects   │
                      └──────┬───────┘
         ┌───────────────────┼───────────────────┬───────────────────┐
         │ 1:N               │ 1:N               │ 1:N               │ 1:N
         ▼                   ▼                   ▼                   ▼
┌──────────────────┐ ┌──────────────┐ ┌──────────────────────┐ ┌───────────────────┐
│uploaded_documents│ │ requirements │ │clarification_question│ │specification_docs │
└──────────────────┘ └──────┬───────┘ └──────────────────────┘ └─────────┬─────────┘
                            │ 1:N                                        │ 1:N
                            ├───────────────────────┐                    ▼
                            ▼                       ▼            ┌─────────────────┐
                 ┌────────────────────┐  ┌─────────────────────┐ │document_versions│
                 │ traceability_links │  │change_impact_reports│ └─────────┬───────┘
                 └────────────────────┘  └─────────────────────┘           │ 1:N
                                                                           ▼
                                                                 ┌─────────────────┐
                                                                 │document_approval│
                                                                 └─────────────────┘
```

* **`users`**: Manages credentials, roles (`admin`, `user`), and access controls.
* **`projects`**: Top-level workspace storing metadata and current `WorkflowStage`.
* **`uploaded_documents`**: Raw file uploads with storage paths, MIME types, and extracted text.
* **`requirements`**: Granular `REQ-NNN` entries with categories, priorities, confidence ratings, and acceptance criteria.
* **`clarification_questions`**: Interactive Q&A items linked to requirement identifiers.
* **`specification_documents`**: Business and Technical specifications storing TipTap AST JSON and plaintext search representations.
* **`document_versions`**: Immutable revision history tracking authors, change summaries, and lineage.
* **`document_approvals`**: Review gate records capturing reviewer feedback, timestamps, and approval decisions.
* **`traceability_links`**: Bi-directional mapping (`REQ-xxx` → `BR-xxx` → `TECH-xxx` → `TC-xxx`).
* **`change_impact_reports`**: Downstream impact predictions, severity levels, and recommendation logs.
* **`audit_logs`**: Tamper-evident ledger recording all lifecycle actions (`create`, `update`, `approve`, `generate`, `restore`).

---

##  Key Features

* **Multi-Format Ingestion**: Upload `.pdf`, `.docx`, or `.txt` documents or paste unstructured text directly.
* **Automated Requirements Extraction**: Deconstructs documents into discrete, testable requirement entities with confidence scores.
* **Interactive Clarification Q&A**: Resolves gaps with guided multiple-choice suggestions before committing to specs.
* **WYSIWYG TipTap Editor**: Full rich-text editing experience with inline formatting, tables, lists, and code blocks.
* **AI Copilot Inline Actions**: Select any section to improve clarity, rewrite professionally, expand details, or generate acceptance criteria.
* **Bi-directional Traceability Matrix**: Real-time coverage indicators (`full`, `partial`, `unmapped`) linking business needs to code components and test cases.
* **Change Impact Blast Radius Simulator**: Tests requirement revisions to predict affected sections and architecture risks prior to code modification.
* **Enterprise Multi-Format Export**: Single-click export to **PDF**, **DOCX** (Word), and **CSV**.

---

##  Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 19, TypeScript, Vite, Tailwind CSS, TipTap Editor, Lucide Icons |
| **Backend** | Python 3.12, FastAPI, SQLAlchemy 2.0 (AsyncIO), Pydantic v2, Alembic |
| **Database** | PostgreSQL 16 (JSONB, asyncpg driver) |
| **AI / LLM** | OpenAI GPT-4o, Custom Prompt Engineering, Deterministic Mock Fallback |
| **Tooling & Infra** | Docker, Docker Compose, uv (Python packaging), Pytest |

---

##  Project Structure

```
sdlc-agent/
├── backend/
│   ├── alembic/                      # Database migrations
│   ├── app/
│   │   ├── agents/                   # Autonomous AI agent implementations
│   │   │   ├── business_spec_agent.py
│   │   │   ├── clarification_agent.py
│   │   │   ├── impact_agent.py
│   │   │   ├── provider.py           # LLM abstraction & deterministic mock
│   │   │   ├── requirement_agent.py
│   │   │   ├── section_agent.py
│   │   │   └── technical_spec_agent.py
│   │   ├── api/v1/endpoints/         # REST API routes (auth, docs, reqs, trace)
│   │   ├── models/                   # SQLAlchemy ORM models
│   │   ├── schemas/                  # Pydantic request/response schemas
│   │   ├── utils/                    # Document conversion, exports, security
│   │   ├── config.py                 # Pydantic settings & env management
│   │   └── main.py                   # FastAPI application factory
│   ├── tests/                        # Comprehensive Pytest test suite
│   ├── Dockerfile
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── components/               # TipTap editor, matrix tables, modals
│   │   ├── pages/                    # Workspace, specs, traceability, dashboard
│   │   ├── services/                 # Axios API clients
│   │   └── types/                    # TypeScript interfaces
│   ├── package.json
│   └── vite.config.ts
├── docs/
│   └── images/                       # Architecture & agent interaction diagrams
│       ├── agent-interactions.png
│       └── system-architecture.png
├── docker-compose.yml
└── README.md
```

---

##  Quickstart Guide

### Option 1: Docker Compose (Recommended)

Run the entire platform (PostgreSQL, FastAPI backend, Vite frontend) with a single command:

```bash
docker-compose up --build
```

Access points:
* **Frontend Application**: `http://localhost:5173`
* **Interactive API Swagger Docs**: `http://localhost:8000/api/docs`
* **PostgreSQL Database**: `localhost:5432` (`sdlc_db`)

---

### Option 2: Local Development Setup

#### Prerequisites
* Node.js 20+ & npm
* Python 3.12+ (recommend using [`uv`](https://github.com/astral-sh/uv))
* PostgreSQL 15+ running locally (or via Docker)

#### 1. Backend Setup

```bash
cd backend

# Create virtual environment
uv venv --python 3.12 .venv
.venv\Scripts\activate          # Windows PowerShell
# source .venv/bin/activate     # macOS / Linux

# Install dependencies
uv pip install -r requirements.txt

# Run migrations
alembic upgrade head

# Start backend server
uvicorn app.main:app --reload --port 8000
```

> **Deterministic Mock Mode**: If `OPENAI_API_KEY` is not provided in your `.env` file, the platform automatically switches to **Mock Mode**, returning deterministic responses so you can test all features and workflows without API costs.

#### 2. Frontend Setup

```bash
cd frontend

# Install dependencies
npm install

# Start Vite development server
npm run dev
```

Visit `http://localhost:5173` to register an account and start managing specifications.

---

##  Running Automated Tests

### Backend Test Suite (Pytest)

```bash
cd backend
.venv\Scripts\pytest -v
```

Tests validate:
* JWT authentication and project permission scoping
* Requirements parsing, validation, and categorization
* Business and Technical specification lifecycles
* Approval gate state enforcement
* Traceability link calculations and change impact blast radius analysis

### Frontend Verification

```bash
cd frontend
npm run build
```

Verifies TypeScript strict type safety and compiles production bundles.

---

##  Environment Variables

Create a `.env` file inside the `backend/` directory:

```ini
# Application Settings
APP_ENV=development
LOG_LEVEL=INFO

# Database Connection
DATABASE_URL=postgresql+asyncpg://sdlc_user:sdlc_pass@localhost:5432/sdlc_db

# Security & Authentication
SECRET_KEY=replace-with-a-random-secure-32-byte-hex-key
ACCESS_TOKEN_EXPIRE_MINUTES=1440

# AI Provider Configuration (Optional for Mock Mode)
OPENAI_API_KEY=
OPENAI_MODEL=gpt-4o

# CORS Allowed Origins
CORS_ORIGINS=["http://localhost:5173","http://localhost:3000"]
```

---

##  License

This project is licensed under the MIT License — see the [LICENSE](LICENSE) file for details.
### VS Code LM Proxy

Start the installed extension with **LM Proxy: Start Server** (or its server command in the Command Palette). Keep VS Code and the proxy running. List available model IDs:

```powershell
(Invoke-RestMethod http://localhost:4000/openai/v1/models).data | Select-Object id
```

For Docker Desktop, configure the current PowerShell session before recreating the backend:

```powershell
$env:OPENAI_BASE_URL = 'http://host.docker.internal:4000/openai/v1'
$env:OPENAI_MODEL = 'MODEL_ID_FROM_LIST'
$env:OPENAI_JSON_MODE = 'false'
docker compose up -d --force-recreate backend
```

No OpenAI key is required for an unauthenticated LM Proxy; the backend supplies a placeholder SDK key. If your proxy requires authentication, set OPENAI_API_KEY to its token. The base URL must include `/openai/v1`. For a backend running outside Docker, use `localhost` instead of `host.docker.internal`. To persist Docker settings, put these variables in a root `.env` file; for a non-container backend use `backend/.env`. Do not commit credentials.

An empty base URL preserves direct OpenAI behavior. With neither a key nor a base URL, deterministic mock mode remains enabled. JSON mode should stay enabled for direct OpenAI; proxy mode relies on JSON instructions in the existing prompts. Model access depends on the models exposed by your installed extension and Copilot account.
