# Apply Tracker

<!-- HORACLE-ECOSYSTEM:START · généré par Horacle Orchestrator (scripts/agent_rules.py) : ne pas éditer ce bloc -->
## Écosystème Horacle

Projet **Apply Tracker** (`apply`), orchestrateur http://127.0.0.1:8700. Ce bloc prime (branches, ports).

- **Branche servie `main`** : `/Users/leolombardini/Documents/apply_tracker_H` n'en change jamais (ni `git checkout` ni `switch`). main servie par :8002 (dist) ; feature/* dans un git worktree, fusion dans main
- Chantier : `git worktree add "../apply_tracker_H-<sujet>" -b feature/<sujet> main`, puis fusion dans `main`.
- Ports réservés, pas de doublon : `apply-api` :8002 (process orchestrateur) ; `apply-web` :5173 (process orchestrateur).
- Redémarrer : `POST http://127.0.0.1:8700/api/services/apply-api/restart` (MCP `service_action`), jamais `kill`.
- Inter-projets au besoin : MCP `code_status` ou `GET /api/drift` (pas `ECOSYSTEM.md` en entier).
- Commits `Co-Authored-By:`, tests verts, aucune base SQLite suivie ou écrite hors de son projet. Changement inter-projets : MCP `log_change` (`project="apply", branch="main"`).
- Horacle UI : `frontend/public/horacle/horacle.{css,js}` = copies, source `Horacle Orchestrator/design/horacle-ui/`.
<!-- HORACLE-ECOSYSTEM:END -->
