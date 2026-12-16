# Etiquetas do Workspace

Atualização incremental para o Tribo OS com o serviço workspace.files já instalado.
O adaptador domain_worker.py carrega servidor/etiquetas.py somente no módulo de arquivos confiável da conta.
Requer SQLAlchemy 2, SQLite, FastAPI e o servidor do Saci. O banco fica ao lado de saci-tags.json.
As etiquetas antigas são importadas ao listar a pasta. Movimentações por fora do Saci não atualizam o índice.

O prefixo da API é /api/apps/service-workspace.files/etiquetas. GET lista o catálogo.
GET /buscar recebe all_of, any_of e exclude. POST /aplicar recebe paths, tags e mode.
POST /definir aceita name, color, previous, parent e merge. GET e POST /colecoes consultam ou salvam filtros.
POST /remover recebe kind e name. A remoção preserva os arquivos.

Para os testes em um checkout sem o runtime instalado, coloque arquivos.py, remotos.py e biblioteca.py
de tribo-os/saci 0.1.20 em instalador/api/saci_files/servidor e execute python3 -m pytest tests/etiquetas_test.py.
