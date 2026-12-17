from fastapi import APIRouter

router = APIRouter()

@router.get('/api/exemplo')
def exemplo():
    return {'mensagem': 'Interface conectada ao servidor Python.'}
