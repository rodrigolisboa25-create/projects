"""Relatorios diarios da PGL (23/11/2026, pedido do usuario): os FUPs que a PGL manda por e-mail varias vezes ao dia.

O n8n (fluxo "NexxusDoc - Embarques", ramo "PGL") le no Gmail o anexo mais recente de cada relatorio e grava
nexxusdoc_pgl_relatorios.json na pasta do sistema (SO o n8n escreve; a 1a carga foi feita com este modulo). O arquivo
guarda a planilha inteira de cada relatorio (colunas e linhas como vieram, datas em AAAA-MM-DD) e, para a pagina
Embarques, um historico por processo (embarques.fup_registro) que vai crescendo: processo que sai do FUP continua la.
A mesma regra esta em JavaScript no fluxo (fup.js); os testes comparam as duas.
"""
from __future__ import annotations

import re
from datetime import datetime
from pathlib import Path
from typing import Any

import embarques

# Relatorios automaticos da PGL (remetente admin@example.com). "assunto" = o que vem no e-mail.
RELATORIOS = {
    "fisia": {"titulo": "Follow Up · Fisia", "assunto": "Relatório de Follow Up - FISIA", "unidade": "Fisia",
              "descricao": "Processos da Fisia (INLINE, PROMO e AMOSTRAS) com o despachante PGL."},
    "zelus": {"titulo": "Follow Up · Fisia / Zelus", "assunto": "Relatório de Follow Up - Fisia / Zelus", "unidade": "Fisia",
              "descricao": "Processos da operação Zelus (Fisia) com o despachante PGL."},
    "sbf": {"titulo": "Follow Up · SBF (Centauro)", "assunto": "Relatório de Follow Up - SBF", "unidade": "Centauro",
            "descricao": "Processos da Centauro / SBF com o despachante PGL."},
}
# Colunas de data (pelo nome): o n8n le a data como numero de serie do Excel; sem a regra do nome, um numero comum
# (ex.: TOTAL 24602) viraria data.
DATA_COL = re.compile(r"^(DT |DATA|EMBARQUE NA ORIGEM|PREVISAO|CHEGADA|PRESENCA|REGISTRO DI|DESEMBARACO|INSPECAO|"
                      r"ENTREGA DA|ENTREGA DOC|NECESSIDADE|DATA_)", re.I)
MONEY_COL = re.compile(r"VALOR|CIF|FOB|FRETE", re.I)


def _texto(v: Any) -> Any:
    if isinstance(v, str):
        v = v.strip()
        return v or None
    if isinstance(v, float) and v.is_integer():
        return int(v)
    return v


def planilha(matriz: list[list[Any]]) -> tuple[list[str], list[list[Any]]]:
    """Linhas cruas da planilha -> (colunas, linhas). O cabecalho e a 1a linha com MODAL e PROCESSO (o FUP da SBF tem
    uma linha de titulo antes); linhas vazias saem; datas viram AAAA-MM-DD."""
    ini = next((i for i, r in enumerate(matriz[:15])
                if {"MODAL", "PROCESSO"} <= {str(c or "").strip().upper() for c in r}), None)
    if ini is None:
        raise ValueError("cabeçalho do FUP não encontrado (sem as colunas MODAL e PROCESSO)")
    cab = [str(c or "").strip() for c in matriz[ini]]
    while cab and not cab[-1]:
        cab.pop()
    datas = [bool(DATA_COL.match(c)) for c in cab]
    linhas = []
    for r in matriz[ini + 1:]:
        lin = []
        for j in range(len(cab)):
            v = r[j] if j < len(r) else None
            if datas[j] and v not in (None, ""):
                v = embarques.fup_data(v) or _texto(v)
            else:
                v = _texto(v)
            lin.append(v)
        if any(v not in (None, "") for v in lin):
            linhas.append(lin)
    return cab, linhas


def ler_xlsx(path: Path) -> tuple[list[str], list[list[Any]]]:
    import openpyxl
    book = openpyxl.load_workbook(path, read_only=True, data_only=True)
    try:
        return planilha([list(r) for r in book.worksheets[0].iter_rows(values_only=True)])
    finally:
        book.close()


def tipo_do_assunto(assunto: str) -> str:
    a = (assunto or "").upper()
    if "ZELUS" in a:
        return "zelus"
    if "FISIA" in a:
        return "fisia"
    return "sbf" if "SBF" in a else ""


def registros(colunas: list[str], linhas: list[list[Any]], fonte: str, visto: str) -> dict[str, dict[str, Any]]:
    """Linhas do FUP -> historico por processo da pagina Embarques (so Fisia e Zelus: a SBF e da Centauro)."""
    out: dict[str, dict[str, Any]] = {}
    for lin in linhas:
        par = embarques.fup_registro(dict(zip(colunas, lin)), fonte, visto)
        if par:
            out[par[0]] = par[1]
    return out


def montar_estado(anterior: dict[str, Any], novos: dict[str, dict[str, Any]]) -> dict[str, Any]:
    """novos = {tipo: {msg, recebido_em, arquivo, colunas, linhas}}. Mesma regra do no 'PGL: montar' do n8n."""
    est = {**anterior}
    est.setdefault("relatorios", {})
    est.setdefault("processos", {})
    for tipo, rel in novos.items():
        meta = RELATORIOS[tipo]
        est["relatorios"][tipo] = {"titulo": meta["titulo"], "assunto": meta["assunto"], **rel}
        if tipo in ("fisia", "zelus"):
            est["processos"].update(registros(rel["colunas"], rel["linhas"], tipo, rel["recebido_em"]))
    est["versao"] = 1
    est["atualizado_em"] = datetime.now().astimezone().isoformat(timespec="seconds")
    return est


def sem_valores(colunas: list[str], linhas: list[list[Any]]) -> tuple[list[str], list[list[Any]]]:
    """Valores em R$/US$ so para master e owners (mesma regra da pagina Embarques)."""
    manter = [j for j, c in enumerate(colunas) if not MONEY_COL.search(c)]
    return [colunas[j] for j in manter], [[lin[j] if j < len(lin) else None for j in manter] for lin in linhas]


# ---------------------------------------------------------------------------
# Programacao do CD Fisia e visao por Season & Division (30/11/2026, pedido do usuario, para repassar ao time contabil).
# Do relatorio de Follow Up FISIA: processos AINDA NAO ENTREGUES (sem ENTREGA DA MERC). Units por divisao vem do proprio
# relatorio (VESTUARIO = Apparel, CALCADO = Footwear, EQUIPAMENTO = Equipment), season = COLECAO; FOB em US$ vem do
# historico do OTR da Nike (quantidade embarcada x FOB_AMOUNT, por divisao), ligado pelo BL/HAWB (CONHECIMENTO).
# Nada estimado: sem previsao de entrega da PGL vale a chegada prevista (marcada); sem OTR o FOB fica vazio.
# ---------------------------------------------------------------------------
DIVISOES = (("ap", "Apparel", "VESTUARIO", "10"), ("fw", "Footwear", "CALCADO", "20"), ("eq", "Equipment", "EQUIPAMENTO", "30"))
_SEASON_ORD = {"SP": 1, "SU": 2, "FA": 3, "HO": 4}


def otr_por_bl(hist: dict[str, list]) -> dict[str, dict[str, Any]]:
    """Do historico do OTR: por BL/HAWB, quantidade e FOB por divisao e quantidade por season (so linhas com os campos
    de 30/11/2026: season, divisao e FOB unitario nos indices 8, 9 e 10)."""
    out: dict[str, dict[str, Any]] = {}
    for v in hist.values():
        if len(v) < 11:
            continue
        q, fob, season, div = v[4] or 0, v[10], v[8] or "", str(v[9] or "")
        # o relatorio da PGL traz o BL sem o codigo do armador ('VNN043398' x 'MAEUVNN043398' no OTR): indexa os dois
        chaves = [x for x in (v[0], v[1]) if x]
        chaves += [x[4:] for x in chaves if re.fullmatch(r"[A-Z]{4}[A-Z0-9]{6,}", x) and re.search(r"\d", x[4:])]
        for c in dict.fromkeys(chaves):
            o = out.setdefault(c, {"div": {}, "season": {}, "sem_fob": 0})
            d = o["div"].setdefault(div, [0.0, 0.0])
            d[0] += q
            if fob is None:
                o["sem_fob"] += 1
            else:
                d[1] += q * fob
            if season:
                o["season"][season] = o["season"].get(season, 0) + q
    return out


def _cntr(volume: Any) -> int:
    m = re.match(r"\s*(\d+)\s*CNTR", str(volume or ""), re.I)
    return int(m.group(1)) if m else 0


def _season_key(s: str) -> tuple:
    m = re.fullmatch(r"([A-Z]{2})(\d{4})", s or "")
    return (int(m.group(2)), _SEASON_ORD.get(m.group(1), 9), s) if m else (9999, 9, s or "~")


def programacao_cd(colunas: list[str], linhas: list[list[Any]], otr: dict[str, dict[str, Any]],
                   planta: str = "", modal: str = "", iniciativa: str = "") -> dict[str, Any]:
    ci = {c: j for j, c in enumerate(colunas)}
    g = lambda lin, c: lin[ci[c]] if c in ci and ci[c] < len(lin) else None  # noqa: E731
    num = lambda v: float(v) if isinstance(v, (int, float)) else 0.0  # noqa: E731
    procs, opcoes = [], {"planta": set(), "modal": set(), "iniciativa": set()}
    for lin in linhas:
        if g(lin, "ENTREGA DA MERC"):
            continue
        p = {"planta": str(g(lin, "PLANTA") or ""), "modal": str(g(lin, "MODAL") or ""), "iniciativa": str(g(lin, "INICIATIVA PROMO AMOSTRA") or "")}
        for k in opcoes:
            if p[k]:
                opcoes[k].add(p[k])
        if (planta and p["planta"] != planta) or (modal and p["modal"] != modal) or (iniciativa and p["iniciativa"] != iniciativa):
            continue
        prev = str(g(lin, "PREVISAO ENTR MERC_FAB") or "")[:10]
        cheg = str(g(lin, "PREVISAO_CHEGADA") or "")[:10]
        p.update(processo=g(lin, "PROCESSO") or "", conhecimento=str(g(lin, "CONHECIMENTO") or ""), colecao=str(g(lin, "COLECAO") or ""),
                 data=prev or cheg, base="entrega" if prev else ("chegada" if cheg else ""), cntr=_cntr(g(lin, "VOLUME")),
                 status=g(lin, "STATUS") or "", **{k: num(g(lin, col)) for k, _, col, _ in DIVISOES})
        k = embarques.chave_bl(p["conhecimento"]) if p["conhecimento"] else ""
        o = otr.get(k) or (otr.get(k[:-1]) if re.fullmatch(r"\d{6,}[A-Z]", k) else None) if k else None  # '1077050824B'
        p["otr"] = o
        procs.append(p)
    # 1) programacao por data estimada de entrega
    datas: dict[str, dict[str, Any]] = {}
    for p in procs:
        d = datas.setdefault(p["data"] or "", {"data": p["data"], "chegada": 0, "entrega": 0, "cntr": 0, "ap": 0.0, "fw": 0.0, "eq": 0.0, "processos": []})
        d[p["base"] or "chegada"] += 1
        d["cntr"] += p["cntr"]
        for k, *_ in DIVISOES:
            d[k] += p[k]
        d["processos"].append(p["processo"])
    prog = sorted(datas.values(), key=lambda x: x["data"] or "9999")
    for d in prog:
        d["total"] = d["ap"] + d["fw"] + d["eq"]
    # data só com processos sem units e sem contêiner (amostras sem quantidade no relatório) não entra: linha zerada
    sem_units = sum(len(d["processos"]) for d in prog if not d["total"] and not d["cntr"])
    prog = [d for d in prog if d["total"] or d["cntr"]]
    # 2) season & division: units do relatorio; FOB do OTR (mesma divisao do mesmo processo)
    seg: dict[tuple, dict[str, Any]] = {}
    sem_otr = {"processos": 0, "units": 0.0}
    for p in procs:
        o = p["otr"]
        season = p["colecao"] or (max(o["season"], key=o["season"].get) if o and o["season"] else "") or "Sem season"
        teve = False
        for k, nome, _, cod in DIVISOES:
            if not p[k]:
                continue
            s = seg.setdefault((season, nome), {"season": season, "divisao": nome, "units": 0.0, "fob": 0.0, "units_sem_fob": 0.0, "processos": 0})
            s["units"] += p[k]
            s["processos"] += 1
            od = (o or {}).get("div", {}).get(cod)
            if od and od[1]:
                s["fob"] += od[1]
                teve = True
            else:
                s["units_sem_fob"] += p[k]
        if not teve and (p["ap"] or p["fw"] or p["eq"]):
            sem_otr["processos"] += 1
            sem_otr["units"] += p["ap"] + p["fw"] + p["eq"]
    ordem = {n: i for i, (_, n, _, _) in enumerate(DIVISOES)}
    segs = sorted(seg.values(), key=lambda s: (_season_key(s["season"]), ordem.get(s["divisao"], 9)))
    for s in segs:
        s["fob"] = round(s["fob"], 2) if s["units"] > s["units_sem_fob"] else None
    tot = {"cntr": sum(d["cntr"] for d in prog), **{k: sum(d[k] for d in prog) for k, *_ in DIVISOES}}
    tot["total"] = tot["ap"] + tot["fw"] + tot["eq"]
    tot["fob"] = round(sum(s["fob"] or 0 for s in segs), 2)
    return {"programacao": prog, "segmentos": segs, "totais": tot, "processos": len(procs),
            "por_chegada": sum(1 for p in procs if p["base"] == "chegada"), "sem_otr": sem_otr, "sem_units": sem_units,
            "opcoes": {k: sorted(v) for k, v in opcoes.items()}}
