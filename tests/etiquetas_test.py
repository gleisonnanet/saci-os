import sys
from pathlib import Path
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'instalador/api/saci_files'))
from servidor import etiquetas as tags


@pytest.fixture
def client(tmp_path,monkeypatch):
    fs=tags.fs
    monkeypatch.setattr(fs,'WORKSPACE',str(tmp_path))
    monkeypatch.setattr(fs,'TAG_FILE',tmp_path/'.config/tags.json')
    monkeypatch.setattr(fs,'TAG_CACHE',{})
    monkeypatch.setattr(tags,'engine',None)
    (tmp_path/'Documents/Pessoal').mkdir(parents=True)
    (tmp_path/'Documents/Pessoal/contato.md').write_text('Original')
    (tmp_path/'Books').mkdir()
    app=FastAPI()
    app.include_router(tags.router)
    app.include_router(fs.router)
    return TestClient(app)

note='Documents/Pessoal/contato.md'


def test_search(client):
    assert client.post('/etiquetas/aplicar',json=dict(paths=[note,'Books'],tags=['Contato','contato'])).is_success
    assert client.post('/etiquetas/aplicar',json=dict(paths=[note],tags=['Profissional'])).is_success
    assert next(t for t in client.get('/etiquetas').json() if t['name']=='Contato')['total']==2
    for q in ['all_of=contato,PROFISSIONAL','any_of=X,profissional','all_of=contato&exclude=profissional']:
        assert len(client.get('/etiquetas/buscar?'+q).json())==1
    assert client.post('/etiquetas/definir',json=dict(previous='Contato',name='Amigos',color='#abcd01')).is_success
    assert client.get('/item?path=Books').json()['tagStyles']==[dict(name='Amigos',color='#abcd01')]
    assert client.post('/etiquetas/definir',json=dict(previous='Amigos',merge=True,name='Profissional',color='#abcd01')).is_success
    assert not any(t['name']=='Amigos' for t in client.get('/etiquetas').json())


def test_move(client):
    assert client.post('/tags',json=dict(path=note,tags=['Teste'])).is_success
    def op(**data):
        assert client.post('/operacoes',json=data).is_success
    op(action='rename',path='Documents/Pessoal',name='Notas')
    op(action='move',path='Documents/Notas',destination='Books')
    path='Books/Notas/contato.md'
    assert client.get('/etiquetas/buscar?all_of=teste').json()[0]['path']==path
    op(action='trash',path=path)
    key=client.get('/pastas?path=.Trash').json()[0]['path']
    op(action='create',path='Books/Notas',name='contato.md')
    assert client.get('/item?path='+path).json()['tags']==[]
    op(action='remove',path=path)
    op(action='restore',path=key)
    assert client.get('/item?path='+path).json()['tags']==['Teste']


def test_legacy(client,tmp_path):
    tags.fs.TAG_CACHE[tags.fs.tag_key(note,(tmp_path/note).stat())]=['Antiga']
    assert client.get('/pastas?path=Documents/Pessoal').json()[0]['tags']==['Antiga']
    assert client.post('/tags',json=dict(path=note,tags=[])).is_success
    assert client.get('/item?path='+note).json()['tags']==[]
    assert (tmp_path/note).read_text()=='Original'


def test_security(client,tmp_path):
    (tmp_path/'Documents/link').symlink_to('/etc')
    for path in ['Documents/link','Documents/link/passwd','Documents/../Books','Documents/.privado','/etc/passwd']:
        assert client.post('/etiquetas/aplicar',json=dict(paths=[note,path],tags=['Erro'])).is_error
    assert not any(t['name']=='Erro' for t in client.get('/etiquetas').json())


def test_edit_and_restart(client):
    client.post('/etiquetas/aplicar',json=dict(paths=[note],tags=['#Pesquisa','Estudo']))
    info=client.get('/item',params={'path':note}).json()
    assert client.post('/edit',json=dict(path=note,content='Atualizado',expected_size=info['size'],
                                          expected_mtime=info['mtime'])).is_success
    tags.engine.dispose()
    tags.engine=None
    assert client.get('/item',params={'path':note}).json()['tags']==['Estudo','Pesquisa']
    assert client.post('/etiquetas/aplicar',json=dict(paths=[note],tags=['pesquisa'],mode='remove')).is_success
    assert client.get('/item',params={'path':note}).json()['tags']==['Estudo']


def test_batch_filter(client):
    for path,labels in [(note,['Contato','Pesquisa']),('Books',['Contato','Trabalho','Arquivado']),
                        ('Documents',['Contato'])]:
        assert client.post('/etiquetas/aplicar',json=dict(paths=[path],tags=labels)).is_success
    matches=client.get('/etiquetas/buscar?all_of=contato&any_of=Pesquisa,Trabalho&exclude=Arquivado').json()
    assert [row['path'] for row in matches]==[note]


def test_tree_and_collection(client):
    def define(name,parent=None,previous=None):
        return client.post('/etiquetas/definir',json=dict(name=name,parent=parent,previous=previous,color='#009966'))
    assert define('Leitura').is_success
    assert define('Arquitetura','Leitura').is_success
    assert define('Leitura','Arquitetura','Leitura').status_code==409
    assert client.post('/etiquetas/colecoes',json=dict(name='Ideias',filters={'Leitura':'all_of','Arquitetura':'exclude'})).is_success
    assert define('Estudo',previous='Leitura').is_success
    assert next(t for t in client.get('/etiquetas').json() if t['name']=='Arquitetura')['parent']=='Estudo'
    tags.engine.dispose()
    tags.engine=None
    assert next(t for t in client.get('/etiquetas/colecoes').json() if t['name']=='Ideias')['filters']=={'Estudo':'all_of','Arquitetura':'exclude'}
    assert client.post('/etiquetas/remover',json=dict(name='Estudo',kind='tag')).status_code==409
    assert client.post('/etiquetas/remover',json=dict(name='Ideias',kind='collection')).is_success
    assert client.post('/etiquetas/remover',json=dict(name='Estudo',kind='tag')).is_success
    assert next(t for t in client.get('/etiquetas').json() if t['name']=='Arquitetura')['parent'] is None


def test_defaults_and_restart(client):
    assert len(client.get('/etiquetas').json())==12
    assert len(client.get('/etiquetas/colecoes').json())==3
    assert client.post('/etiquetas/remover',json={'name':'Estudos','kind':'tag'}).is_success
    tags.engine.dispose()
    tags.engine=None
    assert 'Estudos' not in {t['name'] for t in client.get('/etiquetas').json()}
    assert len(client.get('/etiquetas/colecoes').json())==3


def test_upgrade_preserves_user_data(client):
    with tags.database().begin() as c:
        c.exec_driver_sql('DELETE FROM presets')
        c.exec_driver_sql("UPDATE tags SET color='#123456' WHERE id='pesquisa'")
        c.exec_driver_sql("DELETE FROM hierarchy WHERE child='pesquisa'")
        c.exec_driver_sql("DELETE FROM filters WHERE tag='profissional'")
        tags.seed_once(c)
        assert c.exec_driver_sql("SELECT color FROM tags WHERE id='pesquisa'").scalar()=='#123456'
        assert not c.exec_driver_sql("SELECT 1 FROM hierarchy WHERE child='pesquisa'").first()
        assert not c.exec_driver_sql("SELECT 1 FROM filters WHERE tag='profissional'").first()
