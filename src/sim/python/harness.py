"""
Avaliador do código do jogador, executado dentro do Pyodide.

Recebe um pedido em JSON e devolve fatos em JSON (saída, erros, valores
retornados, estrutura do código). Quem decide se a missão passou é o
TypeScript (src/core/validators/python.ts).
"""

import ast
import builtins
import difflib
import io
import json
import linecache
import math
import sys
import traceback

ARQUIVO = "<seu código>"
LIMITE_SAIDA = 10_000


class EntradaNaoSuportada(Exception):
    """O jogo não tem teclado para o input(): os dados chegam por parâmetro."""


def _input_desativado(*_args, **_kwargs):
    raise EntradaNaoSuportada("input() não é usado nas missões")


def _registrar_fonte(codigo):
    # Faz o traceback mostrar as linhas do jogador.
    linecache.cache[ARQUIVO] = (len(codigo), None, codigo.splitlines(True), ARQUIVO)


def _nomes_visiveis(namespace, erro):
    nomes = set(namespace) | set(dir(builtins))
    tb = erro.__traceback__
    while tb is not None:
        if tb.tb_frame.f_code.co_filename == ARQUIVO:
            nomes |= set(tb.tb_frame.f_locals)
        tb = tb.tb_next
    return sorted(n for n in nomes if not n.startswith("_"))


def _descrever_erro(erro, namespace):
    te = traceback.TracebackException.from_exception(erro)
    # Só os quadros do código do jogador: o avaliador não interessa a ele.
    te.stack = traceback.StackSummary.from_list(
        [quadro for quadro in te.stack if quadro.filename == ARQUIVO]
    )
    linha = None
    if isinstance(erro, SyntaxError) and erro.filename == ARQUIVO:
        linha = erro.lineno
    elif te.stack:
        linha = te.stack[-1].lineno

    descricao = {
        "type": type(erro).__name__,
        "message": str(erro) if not isinstance(erro, SyntaxError) else (erro.msg or ""),
        "line": linha,
        "traceback": "".join(te.format()).rstrip(),
    }
    nome = getattr(erro, "name", None)
    if isinstance(erro, NameError) and nome:
        descricao["name"] = nome
        parecidos = difflib.get_close_matches(nome, _nomes_visiveis(namespace, erro), n=1, cutoff=0.7)
        if parecidos:
            descricao["suggestion"] = parecidos[0]
    return descricao


class _Saida(io.StringIO):
    def write(self, texto):
        if self.tell() < LIMITE_SAIDA:
            return super().write(texto)
        return len(texto)


def _executar(codigo, namespace, funcao=None, argumentos=()):
    """Executa o módulo (funcao=None) ou chama uma função; devolve (valor, saída, erro)."""
    saida = _Saida()
    anterior = sys.stdout
    sys.stdout = saida
    try:
        if funcao is None:
            exec(compile(codigo, ARQUIVO, "exec"), namespace)
            valor = None
        else:
            valor = funcao(*argumentos)
        erro = None
    except BaseException as e:  # noqa: BLE001 — o erro do jogador vira dado
        valor, erro = None, _descrever_erro(e, namespace)
    finally:
        sys.stdout = anterior
    texto = saida.getvalue()
    if len(texto) >= LIMITE_SAIDA:
        texto = texto[:LIMITE_SAIDA] + "\n... (saída cortada)"
    return valor, texto, erro


def _para_json(valor):
    """Valor retornado → JSON (quando possível) e repr (sempre)."""
    def converter(v):
        if v is None or isinstance(v, (bool, str)):
            return v
        if isinstance(v, int):
            return v
        if isinstance(v, float):
            if math.isfinite(v):
                return v
            raise ValueError("não finito")
        if isinstance(v, (list, tuple)):
            return [converter(x) for x in v]
        if isinstance(v, dict) and all(isinstance(k, str) for k in v):
            return {k: converter(x) for k, x in v.items()}
        raise ValueError("tipo sem JSON")

    try:
        return {"json": converter(valor), "repr": repr(valor), "jsonable": True}
    except ValueError:
        return {"json": None, "repr": repr(valor), "jsonable": False}


def _consultar_funcao(namespace, nome):
    funcao = namespace.get(nome)
    if funcao is None:
        # Quase acertou: uma função do jogador com nome parecido.
        definidas = [
            n for n, v in namespace.items()
            if callable(v) and getattr(getattr(v, "__code__", None), "co_filename", None) == ARQUIVO
        ]
        parecidas = difflib.get_close_matches(nome, definidas, n=1, cutoff=0.6)
        return {
            "kind": "function",
            "exists": False,
            "callable": False,
            "params": None,
            "similar": parecidas[0] if parecidas else None,
        }
    if not callable(funcao):
        return {"kind": "function", "exists": True, "callable": False, "params": None, "similar": None}
    codigo = getattr(funcao, "__code__", None)
    params = codigo.co_argcount if codigo is not None else None
    return {"kind": "function", "exists": True, "callable": True, "params": params, "similar": None}


def _consultar_chamada(codigo, namespace, nome, argumentos_json):
    funcao = namespace.get(nome)
    if not callable(funcao):
        return {"kind": "call", "ok": False, "missing": True, "value": None, "stdout": "", "error": None}
    argumentos = json.loads(argumentos_json)  # cópia nova a cada caso
    valor, texto, erro = _executar(codigo, namespace, funcao, argumentos)
    return {
        "kind": "call",
        "ok": erro is None,
        "missing": False,
        "value": _para_json(valor) if erro is None else None,
        "stdout": texto,
        "error": erro,
    }


def _consultar_ast(arvore, nome_funcao, nos, chamadas):
    alvo = arvore
    if nome_funcao is not None:
        alvo = next(
            (n for n in ast.walk(arvore) if isinstance(n, ast.FunctionDef) and n.name == nome_funcao),
            None,
        )
    if alvo is None:
        return {"kind": "ast", "functionFound": False, "nodes": {}, "calls": {}}
    presentes = {type(n).__name__ for n in ast.walk(alvo)}
    chamados = {
        n.func.id
        for n in ast.walk(alvo)
        if isinstance(n, ast.Call) and isinstance(n.func, ast.Name)
    }
    return {
        "kind": "ast",
        "functionFound": True,
        "nodes": {n: n in presentes for n in nos},
        "calls": {c: c in chamados for c in chamadas},
    }


def avaliar(pedido_json):
    pedido = json.loads(pedido_json)
    codigo = pedido["code"]
    _registrar_fonte(codigo)
    namespace = {"__name__": "__main__", "input": _input_desativado}
    _, saida, erro = _executar(codigo, namespace)
    resposta = {"stdout": saida, "error": erro, "results": []}
    if pedido["type"] == "run" or erro is not None:
        return json.dumps(resposta)

    try:
        arvore = ast.parse(codigo)
    except SyntaxError:
        arvore = None
    for consulta in pedido["queries"]:
        tipo = consulta["kind"]
        if tipo == "function":
            resposta["results"].append(_consultar_funcao(namespace, consulta["name"]))
        elif tipo == "call":
            resposta["results"].append(
                _consultar_chamada(codigo, namespace, consulta["name"], json.dumps(consulta["args"]))
            )
        elif tipo == "ast" and arvore is not None:
            resposta["results"].append(
                _consultar_ast(arvore, consulta.get("function"), consulta["nodes"], consulta["calls"])
            )
    return json.dumps(resposta)
