# How the SDLC Specification Agent Works

This guide explains the implementation in this repository, including the added LM Proxy integration, theme switching, Markdown rendering and AI connection indicator. It distinguishes implemented behavior from intended capabilities. It does not claim that every workflow has passed end-to-end testing.

## 1. Purpose

The application helps a person turn an informal project description into requirements, clarification questions, a business specification and a technical specification. People review and approve the output rather than allowing AI to make the final decision.

For example, a user might enter “Build an appointment booking application.” The system asks the model to identify individual requirements, flag missing details and suggest questions. Answers then become context for specification drafting.

It is a documentation and requirements-management application, not an automatic application builder. It does not implement or deploy the software described by a generated specification.

## 2. High-level architecture

```mermaid
flowchart LR
    User[Project owner] --> Browser[React application]
    Browser -->|HTTP /api requests| API[FastAPI backend]
    API --> DB[(PostgreSQL)]
    API --> Files[Uploaded files]
    API --> Agents[Specialized prompt functions]
    Agents --> Provider[Shared AI provider]
    Provider --> OpenAI[Direct OpenAI]
    Provider --> Proxy[VS Code LM Proxy]
    Provider --> Mock[Deterministic mock responses]
```

Only one configured provider path is used for a request. The drawing shows alternatives, not simultaneous calls to all providers.

The README contains existing conceptual illustrations:

![System architecture](images/system-architecture.png)

![Agent interactions](images/agent-interactions.png)

These illustrations describe the intended architecture; the source behavior described below is authoritative where details differ.

### Technology responsibilities

| Technology | Responsibility |
| --- | --- |
| React and TypeScript | Browser screens, editing interactions and local UI state |
| React Router | Login, registration, dashboard and project navigation |
| React Query | Fetching, caching and refreshing backend data |
| Axios | Shared HTTP client and bearer-token attachment |
| Tailwind CSS and CSS variables | Layout, components and light/dark themes |
| TipTap | Structured rich-text editing |
| Marked and DOMPurify | Markdown parsing and sanitization before editor conversion |
| FastAPI and Pydantic | API routing, dependency injection and data validation |
| SQLAlchemy | Asynchronous database access and entity mapping |
| PostgreSQL | Durable application records |
| OpenAI Python SDK | Requests to OpenAI or an OpenAI-compatible proxy |
| Docker Compose | Running the frontend, backend and database together |

## 3. Repository map

```text
sdlc-agent/
  docker-compose.yml
  .env                         Local Compose configuration, if created
  backend/
    app/
      main.py                  Startup, application registration and health checks
      config.py                Environment-driven settings
      database.py              Engine and database-session lifecycle
      models/__init__.py       Persistent entities and enums
      schemas/__init__.py      Request and response schemas
      api/v1/endpoints/        HTTP workflow handlers
      agents/                  Prompts and shared provider
      utils/                   Authentication, extraction and document helpers
    tests/                     Backend tests
    alembic/                   Migration infrastructure
    .env.example               Backend configuration example
  frontend/
    src/
      App.tsx                  Routes and application providers
      main.tsx                 Browser entry point and global theme switch
      pages/                   Authentication, dashboard and workspace screens
      components/              Editor, navigation, status and reusable UI
      contexts/                Authentication state
      services/                HTTP client and API wrappers
      types/                   Shared frontend data contracts
      index.css                Component styling and theme variables
  docs/
    images/                    README architecture illustrations
```

## 4. What happens when the application starts

### Docker startup

The Compose definition creates three services:

1. **db:** PostgreSQL 15 Alpine, with persistent database storage and a readiness health check.
2. **backend:** A Python container running Uvicorn and FastAPI on port 8000. It waits for the database health check.
3. **frontend:** A Node build stage compiles the React application; Nginx serves the resulting assets on port 5173 and proxies API traffic.

The frontend is a built application in Docker, not the Vite development server. Editing source files therefore requires rebuilding the frontend image. The backend has a source bind mount and runs Uvicorn with reload enabled.

### Backend startup

[main.py](../backend/app/main.py) initializes database access. Development startup creates missing tables. Production skips automatic table creation and therefore requires a separately provisioned schema. Initialization failures now stop startup instead of being silently ignored.

Demo-administrator seeding is opt-in through `SEED_DEMO_ADMIN`. It is disabled by default and prohibited in production. Users can register their own account through the UI.

`/health` is a simple liveness endpoint. `/ready` executes a database query and reports whether the database is reachable. Neither proves that live AI generation works.

## 5. Authentication and ownership

The registration endpoint validates account input, checks email and username uniqueness, hashes the password and saves a user record. Login verifies the password hash and returns a signed JWT containing the user's identity.

The frontend stores its authentication state in local storage. The Axios request interceptor adds `Authorization: Bearer <token>` to requests. The backend authentication dependency decodes the token and resolves an active user from the database.

Protected frontend routes prevent ordinary navigation into authenticated screens without a session. Backend authorization is still essential: document and project handlers check that the current user owns the project.

Roles exist in the user model, but the inspected document workflow is primarily owner-based. It does not provide a complete independent-reviewer or organization-membership system.

Logout discards client-side credentials. The current stateless implementation does not revoke a previously issued token at the server. Passwords are hashes and cannot be retrieved as readable passwords.

## 6. End-to-end project workflow

```mermaid
flowchart TD
    A[Create project] --> B[Enter text or upload input]
    B --> C[Analyze requirements]
    C --> D[Review requirements and answer clarifications]
    D --> E[Generate business specification]
    E --> F[Edit and review]
    F --> G[Approve business specification]
    G --> H[Generate technical specification]
    H --> I[Edit and approve technical specification]
    I --> J[Inspect traceability and export]
```

The UI displays seven workflow stages: requirements, clarification, business specification, business approval, technical specification, technical approval and export. Workflow-stage metadata is not equivalent to a comprehensive state machine; explicit endpoint checks enforce particular gates.

### 6.1 Create a project

A project stores its name, description, owner, business domain, objectives, status and workflow stage. The dashboard and project list fetch owned projects through the project service.

### 6.2 Intake and requirement extraction

The requirement-analysis endpoint accepts text and supported uploaded input. File helpers extract text from formats such as PDF, DOCX and TXT. Uploaded file metadata and extracted text are stored, while uploaded bytes are written to the upload directory using a generated filename.

The backend combines the input and calls the requirement agent. It expects structured requirement objects containing fields such as requirement ID, title, description, category, priority, acceptance criteria, assumptions and confidence.

The endpoint creates requirement records and clarification questions from the AI results. Unknown category or priority strings are handled through enum fallback logic.

**Important:** fresh analysis deletes the old requirements before storing the new set. Re-analysis is a replacement operation, not an append-only conversation. Existing relationships and downstream documentation need careful review after it.

### 6.3 Clarification

The clarification agent generates prioritized questions and rationales from extracted requirements. The UI lets users answer questions; the API also supports batch answers and an apply-to-requirements action.

Answered questions become context for document generation. Skipped questions can remain unresolved and are represented as such in business-spec context. AI-generated assumptions are not automatically confirmed stakeholder requirements.

### 6.4 Business specification

The generation endpoint verifies project ownership and requires requirements to exist. It gathers requirement fields and clarification history, then calls the business-spec prompt function.

The model is asked for a JSON document with a title and section array. Typical sections include objectives, scope, stakeholders, requirements, business rules, use cases, assumptions, risks and acceptance criteria. These are prompt instructions, not a guarantee of completeness or standards compliance.

The backend validates the section structure, converts the sections to TipTap JSON, derives plain text, stores the document as a draft and creates a version snapshot. Re-generation reuses the document record, increments its revision and clears its previous approval pointer.

### 6.5 Business approval

The owner reviews the document in the editor. Approval creates a snapshot marked approved, stores an approval record and updates the document's approved-version pointer and status. The frontend explicitly saves current editor content before requesting approval.

Ordinary editing of an approved document is blocked by the backend. Restore and regeneration can produce a new draft while preserving previous snapshots. This is application-level protection, not immutable or tamper-proof database storage.

### 6.6 Technical specification

The technical-generation endpoint checks that the business document is approved. Without that approval it returns an error. It uses business content, requirements and answered clarification questions as context for the technical prompt.

The generated draft can describe architecture, data models, interfaces, security and deployment. Its version snapshot records the approved business version on which it was based. Changes to business content through the revised regeneration and restore paths mark dependent technical work outdated and clear stale approvals.

### 6.7 Export

The export endpoint supports PDF and DOCX; traceability can be exported as CSV. The document export handlers primarily use stored plain text or text extracted from the TipTap structure.

Consequently, the rich formatting displayed in the browser is not a guarantee of equivalent PDF/DOCX formatting. The current export path is separate from frontend Markdown rendering, and Mermaid code is not automatically converted into diagram images.

## 7. The AI layer

### Specialized functions, not independent autonomous agents

| Module | Task |
| --- | --- |
| `requirement_agent.py` | Extract structured requirements from input |
| `clarification_agent.py` | Generate clarification questions |
| `business_spec_agent.py` | Draft business-facing specifications |
| `technical_spec_agent.py` | Draft technical specifications |
| `section_agent.py` | Rewrite, expand or analyze selected content |
| `impact_agent.py` | Assess likely effects of a requirement change |

Each module mainly defines instructions, assembles context and calls [provider.py](../backend/app/agents/provider.py). FastAPI workflow code orchestrates the calls. There is no independent agent scheduler, shared autonomous planning loop or tool-execution runtime in this implementation.

### Provider selection

| Configuration | Behavior |
| --- | --- |
| No API key and no base URL | Deterministic mock responses |
| API key with no custom base URL | Direct OpenAI through the SDK |
| Custom base URL | OpenAI-compatible provider such as LM Proxy |

The model is selected by `OPENAI_MODEL`. A custom endpoint without a key uses a placeholder SDK key for unauthenticated proxies. `OPENAI_JSON_MODE=false` omits the SDK `response_format` field for compatible proxies that do not implement it.

The provider parses returned JSON and can remove an enclosing Markdown code fence. Specification validation accepts section headings named either `heading` or `title`, matching live prompts and mock responses.

Mock mode uses predefined responses and prompt routing. It is useful for application testing but does not perform real inference or prove generation quality. Specification routing now checks the declared role before incidental keywords such as “clarification.”

### LM Proxy request path

```mermaid
sequenceDiagram
    participant UI as Browser
    participant API as FastAPI container
    participant Proxy as LM Proxy in VS Code
    participant LM as Copilot model
    UI->>API: Generate specification
    API->>Proxy: POST /openai/v1/chat/completions
    Proxy->>LM: Model request through VS Code
    LM-->>Proxy: Generated response
    Proxy-->>API: OpenAI-compatible response
    API->>API: Parse, validate and persist
    API-->>UI: Document JSON
```

With Docker Desktop, the backend reaches the host through `host.docker.internal`. Using `localhost` inside the backend container would refer to that container, not the host's VS Code extension.

### Failure handling

Specification-generation failures produce a 502 response. If a document already exists, it is marked failed and stale approvals are cleared through the failure handler. A first-generation failure may leave no specification document, so the UI still shows “not generated.”

Generation runs within the HTTP request; there is no durable background queue. Large requests, model quotas, proxy availability, malformed output and request timeouts can still cause failures.

## 8. Frontend behavior

### Routing and server state

[App.tsx](../frontend/src/App.tsx) wraps routes in React Query and authentication providers. Login and registration are public; dashboard, projects and project workspace routes use protected routing and a shared layout.

The service layer wraps API endpoints. React Query caches server results and invalidation/refetch updates screens after mutations. Form fields, modal visibility and editor interactions use local React state.

### Rich-text and Markdown

The backend's initial section converter places body content into paragraphs. Model-generated Markdown may therefore arrive as literal text inside TipTap JSON.

[documentMarkdown.ts](../frontend/src/components/documentMarkdown.ts) handles that legacy content in the browser:

1. Identify plain, unmarked text paragraphs.
2. Parse their text as Markdown using Marked.
3. Sanitize the resulting HTML with DOMPurify.
4. Convert HTML into TipTap JSON with the registered editor extensions.

The editor supports headings, emphasis, lists, code and tables. Existing approved records are not rewritten simply to display formatted content. AI rewrite results use the same parser before insertion. Saving a draft persists the current editor JSON and extracted text.

List markers use outside positioning with indentation, so TipTap's paragraph elements inside list items do not put bullets on separate lines. Markdown parsing operates on individual existing paragraphs; Markdown constructs split across stored paragraph boundaries can require further normalization.

### Autosave, history and approval

Editing schedules an autosave after a short debounce. Version-history and restore actions use backend snapshot endpoints. Approval saves current content first, then submits an approval request.

This improves save ordering but does not eliminate every concurrent-save or multi-tab race. There is no comprehensive optimistic concurrency protocol that rejects stale edits by expected revision.

### Light and dark mode

The theme switch updates the document theme and saves the choice under `sdlc-theme` in local storage. An early script applies the saved preference, or the operating-system preference when none exists, before the application renders.

Tailwind color tokens reference CSS variables, allowing shared components to change palette together. Additional semantic colors and custom workspace styles adapt to light mode.

### AI connection indicator

The top-bar indicator requests the authenticated `/api/ai/status` endpoint periodically. The backend checks mock configuration or calls the provider's model-list endpoint with a timeout. It reports connected only when the configured model appears in the list.

**Connected means the provider was reachable and the model was listed.** It does not guarantee available generation quota, that a subsequent prompt will succeed, or that output will be correct. A provider that does not expose a compatible model-list endpoint may be shown as unavailable despite supporting generation.

## 9. Persistent data model

| Entity | Stored information |
| --- | --- |
| User | Identity, password hash, role and active state |
| Project | Owner, metadata and workflow stage |
| UploadedDocument | Input metadata and extracted text |
| Requirement | Structured requirement and source-related fields |
| ClarificationQuestion | Questions, answers and resolution status |
| SpecificationDocument | Current document content, state and revision |
| DocumentVersion | Content snapshot and business-version dependency |
| DocumentApproval | Approver, action, comments and version association |
| TraceabilityLink | Requirement and downstream reference fields |
| TestCase | Test-case data model; not proof of executable test generation |
| ChangeImpactReport | Saved change-impact analysis |
| AuditLog | Selected lifecycle events |

```mermaid
erDiagram
    USER ||--o{ PROJECT : owns
    PROJECT ||--o{ REQUIREMENT : contains
    PROJECT ||--o{ CLARIFICATION_QUESTION : contains
    PROJECT ||--o{ SPECIFICATION_DOCUMENT : contains
    SPECIFICATION_DOCUMENT ||--o{ DOCUMENT_VERSION : snapshots
    SPECIFICATION_DOCUMENT ||--o{ DOCUMENT_APPROVAL : receives
    REQUIREMENT ||--o{ TRACEABILITY_LINK : references
    PROJECT ||--o{ CHANGE_IMPACT_REPORT : records
```

The model definitions are in [models/__init__.py](../backend/app/models/__init__.py). SQLAlchemy maps Python entities to database records. The database dependency supplies a session for a request, while handlers commit their changes and the dependency rolls back exceptions.

## 10. Traceability, impact and validation

### Traceability

The traceability endpoint reads stored links. If no links exist, it creates initial rows from requirements, using generated business references such as `BR-001`. Technical and test references initially remain empty. Coverage is initially partial when acceptance criteria exist, otherwise none.

These initial references are scaffolding, not verified semantic links to exact document sections or implemented code. The first traceability GET can write these initial rows. Existing rows are not necessarily rebuilt automatically after every subsequent requirement change.

### Change impact

The impact endpoint checks ownership, finds the selected project requirement, assembles context and invokes the impact agent. The resulting report identifies likely affected sections or components and recommended updates. It is an AI assessment, not static dependency analysis of an actual target codebase.

### Validation

The project-validation endpoint performs application checks over current requirements and specifications, returning issues, warnings and information. It can flag missing artifacts and inconsistencies such as technical content existing without business approval. It is not a formal compliance or correctness certification.

## 11. Important API routes

All routes below use the `/api` prefix.

| Method | Route | Purpose |
| --- | --- | --- |
| POST | `/auth/register` | Create account |
| POST | `/auth/login` | Obtain token |
| GET | `/auth/me` | Current authenticated account |
| GET / POST | `/projects` | List or create projects |
| GET / PATCH / DELETE | `/projects/{id}` | Read, change or remove owned project |
| POST | `/projects/{id}/requirements/analyze` | Extract requirements from input |
| POST | `/projects/{id}/clarifications/generate` | Generate questions |
| POST | `/projects/{id}/clarifications/answer` | Submit answers |
| POST | `/projects/{id}/business-spec/generate` | Generate business draft |
| POST | `/projects/{id}/technical-spec/generate` | Generate gated technical draft |
| PATCH | `/documents/{id}` | Save document edits |
| POST | `/documents/{id}/approve` | Approve document version |
| GET | `/documents/{id}/versions` | Retrieve snapshot history |
| POST | `/documents/{id}/restore-version` | Restore content into a draft |
| POST | `/documents/{id}/improve-section` | Request AI assistance |
| GET | `/projects/{id}/traceability` | Read or initialize matrix |
| POST | `/projects/{id}/analyze-impact` | Analyze proposed requirement change |
| POST | `/projects/{id}/validate` | Run project checks |
| POST | `/documents/{id}/export` | Export specification |
| GET | `/ai/status` | Check provider/model visibility |

For exact input fields, query parameters and response schemas, use the running OpenAPI interface at `http://localhost:8000/api/docs`.

## 12. Configuration and everyday operation

### Configuration locations

- A root `.env` supplies Compose variable interpolation.
- `backend/.env` supplies settings when running the backend directly from that directory.
- Compose passes selected environment values into the container; it does not automatically forward every arbitrary setting from the root file.
- PowerShell `$env:` variables can override matching Compose interpolation values. They are temporary to the shell session.
- Provider settings are loaded when the backend process starts; changing them requires process reload or container recreation.

Never put provider keys in frontend code or commit environment files containing credentials.

### Persistent LM Proxy configuration

Create a root `.env` with the following non-secret settings, substituting a real exposed model ID:

```dotenv
OPENAI_BASE_URL=http://host.docker.internal:4000/openai/v1
OPENAI_MODEL=your-actual-model-id
OPENAI_JSON_MODE=false
```

List models from PowerShell while the extension server is running:

```powershell
(Invoke-RestMethod http://localhost:4000/openai/v1/models).data |
  Select-Object id
```

Start the application from the repository root:

```powershell
docker compose up --build -d
```

Open `http://localhost:5173`, register or log in, create a project and follow its workflow. Keep VS Code and LM Proxy running when using that provider.

After changing provider configuration:

```powershell
docker compose up -d --force-recreate backend
```

After changing frontend source:

```powershell
docker compose up --build -d frontend
```

For frontend live reload, start Vite separately with `npm run dev -- --port 5174` from the frontend directory while the backend remains available on port 8000.

### Storage and user inspection

PostgreSQL records live in the Compose database volume, not the environment file. Uploaded bytes use the upload volume. Normal container restarts preserve these volumes.

```powershell
docker compose exec db psql -U sdlc_user -d sdlc_db
```

```sql
SELECT id, email, username, full_name, role, is_active FROM users;
```

Do not expect readable user passwords: only password hashes are stored. The current UI does not provide a full administrative user-management screen.

## 13. Testing and current boundaries

The original backend suite covers authentication, projects, requirements, specifications and traceability using mock AI and an in-memory SQLite database. Those database fixtures require `aiosqlite`, which was missing from the tested container environment.

Focused regression tests added later cover specification heading contracts, mock routing with actual prompts, proxy configuration and JSON response handling. Eleven focused tests passed in a temporary backend container at the time of those changes. This does not establish that the full database-dependent suite or live LM Proxy generation passed.

Recent frontend changes passed TypeScript/Vite production builds. A successful build is not a browser-level visual or end-to-end workflow test.

Known areas for further work include:

- Actual Alembic migration revisions and a documented production migration process.
- Durable background generation jobs and clearer provider-specific errors.
- Optimistic concurrency and stronger revision-specific approval checks.
- Complete downstream invalidation after every possible requirement mutation.
- Verified traceability to actual document sections, technical components and tests.
- Export fidelity for rich text, tables and diagrams.
- Live-output quality evaluation and source-grounding checks.
- Complete role-aware review policies and audit coverage.

## 14. Troubleshooting guide

| Symptom | Likely area to inspect |
| --- | --- |
| AI mock mode | Neither provider key nor custom base URL reached the backend |
| AI unavailable | Proxy stopped, unreachable host, incompatible models endpoint or failed authentication |
| Model unavailable | Configured ID does not appear in the provider model list |
| Generation returns 502 | Provider error or malformed specification output; inspect backend logs |
| Technical generation rejected | Business document is not currently approved |
| Frontend still looks old | Docker serves built assets; rebuild frontend and refresh |
| Literal Markdown or misplaced bullets | Verify the latest Markdown parser and editor CSS are deployed |
| Root environment change has no effect | Existing container needs recreation, or a shell variable overrides the file |
| Missing production tables | Production skips table creation; provision schema through a migration process |

## 15. Summary

The browser collects user intent and presents lifecycle artifacts. FastAPI enforces ownership and selected approval gates, orchestrates specialized prompt calls and persists records through SQLAlchemy. PostgreSQL stores the project history. A shared provider connects those prompts to OpenAI, LM Proxy or deterministic mocks. Human review remains the final authority on whether generated requirements and specifications are suitable for implementation.
