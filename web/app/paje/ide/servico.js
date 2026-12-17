import {barramento} from "./barramento.js";

export class Servico {
  static listar(colecao) {
    return this.requisitar("GET", colecao);
  }

  static obter(colecao, id) {
    return this.requisitar("GET", colecao + "/" + encodeURIComponent(id));
  }

  static criar(colecao, dados) {
    return this.requisitar("POST", colecao, dados);
  }

  static atualizar(colecao, id, dados) {
    return this.requisitar("PUT", colecao + "/" + encodeURIComponent(id), dados);
  }

  static excluir(colecao, id) {
    return this.requisitar("DELETE", colecao + "/" + encodeURIComponent(id));
  }

  // Adaptador das conexões configuradas no designer.
  static executar(endpoint, valor) {
    const url = endpoint.path.replace("{id}", encodeURIComponent(valor));
    const dados = ["POST", "PUT", "PATCH"].includes(endpoint.method)
      ? {[endpoint.field]: valor} : undefined;
    return this.requisitar(endpoint.method, url, dados);
  }

  static async requisitar(metodo, url, dados) {
    const opcoes = {method: metodo};
    if (dados !== undefined) {
      opcoes.headers = {"Content-Type": "application/json"};
      opcoes.body = JSON.stringify(dados);
    }
    try {
      const resposta = await fetch(url, opcoes);
      const texto = await resposta.text();
      const json = resposta.headers.get("Content-Type")?.includes("json");
      const resultado = texto && json ? JSON.parse(texto) : texto || null;
      if (!resposta.ok) throw new Error(resultado?.detail || "HTTP " + resposta.status);
      barramento.dispatchEvent(new CustomEvent("servico:sucesso", {
        detail: {metodo, url, status: resposta.status, resultado}
      }));
      return resultado;
    } catch (erro) {
      barramento.dispatchEvent(new CustomEvent("servico:erro", {detail: {metodo, url, erro}}));
      throw erro;
    }
  }
}
