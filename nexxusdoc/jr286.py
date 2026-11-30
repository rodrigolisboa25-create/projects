"""Licenciado JR 286 (26/11/2026, demanda da equipe): converte a Invoice (CI) e o Packing List (PL)
de cada pedido, em PDF (soltos ou dentro de .zip), para Excel e confere CI x PL x planilha resumo da JR ("SHIPMENT DATA").
Os processos ficam em Sua Area > Processos > JR 286 > INLINE > <pasta do processo>. O SAP fica de fora (a equipe confere).

Trava (sem falso negativo): documento que nao fecha (soma das linhas diferente do total, quantidade x preco diferente do
total da linha, numero diferente do nome do arquivo, campo obrigatorio vazio) vai para "Conferir PDF" e nunca passa como
conferido."""
from __future__ import annotations

import hashlib
import io
import re
import zipfile
from datetime import datetime
from pathlib import Path
from typing import Any

PASTA = ("JR 286", "INLINE")
TOL_VALOR = 0.05   # US$
TOL_PESO = 0.5     # kg
VERSAO = 1


def pid_de(nome: str) -> str:
    return hashlib.sha1(f"{PASTA[0]}/{PASTA[1]}/{nome}".lower().encode("utf-8")).hexdigest()[:16]


def _num(s: Any) -> float | None:
    if s is None or s == "":
        return None
    if isinstance(s, (int, float)):
        return float(s)
    t = str(s).strip().replace(",", "")
    try:
        return float(t)
    except ValueError:
        return None


def _br(v: float | None, casas: int = 2) -> str:
    """Numero no formato brasileiro (1.234,56) para as mensagens da conferencia."""
    if v is None:
        return "-"
    return f"{v:,.{casas}f}".replace(",", "X").replace(".", ",").replace("X", ".")


def _txt_pdf(dados: bytes, layout: bool = False) -> str:
    from pypdf import PdfReader
    r = PdfReader(io.BytesIO(dados))
    if layout:
        return "\n".join(p.extract_text(extraction_mode="layout") or "" for p in r.pages)
    return "\n".join(p.extract_text() or "" for p in r.pages)


# ---------------------------------------------------------------- Invoice
HS_RE = re.compile(r"^(?:\d{4}\.\d{2}(?:\.\d{2,4})?|\d{8,10})$")  # 3924.90.0000, 6117.80.90 ou 4202320000
ITEM_RE = re.compile(r"^[A-Z]\.[A-Z0-9]+(?:\.[A-Z0-9]+){2,5}$")  # N.000.0040.492.32, J.KN.00.010.OS, N.NN.52.010.OS


def ler_ci(texto: str) -> dict[str, Any]:
    g = lambda p: (m.group(1).strip() if (m := re.search(p, texto)) else "")  # noqa: E731
    ci: dict[str, Any] = {
        "invoice": g(r"INVOICE NUMBER\s*(\d+)"), "pedido": g(r"CUST PO:\s*(\d+)"), "data": g(r"DATE OF ISSUE:\s*([0-9A-Z-]+)"),
        "incoterm": g(r"INCOTERMS:\s*([^\n]+)"), "local": g(r"PLACE OF ISSUE:\s*([^\n]+)"),
        "pais_exportacao": g(r"COUNTRY OF EXPORT\s*\n\s*([^\n]+)"),
        "caixas": _num(g(r"Box Count:\s*([\d,]+)")), "peso_bruto": _num(g(r"Weight\(KGS\)\s*:\s*([\d,.]+)")),
        "peso_liquido": _num(g(r"NET WEIGHT:\s*([\d,.]+)")), "total": _num(g(r"Total\s+USD\s*([\d,]+\.\d+)")),
        "pagamento": g(r"PAYMENT TERMS:\s*([^\n]+)"), "linhas": [], "erros": []}
    fab = re.search(r"MANUFACTURER \(NAME & ADDRESS\)\s*\n([^\n]+)\n([^\n]*)", texto)
    ci["fabricante"], ci["endereco_fabricante"] = (fab.group(1).strip(), fab.group(2).strip()) if fab else ("", "")
    # blocos de linha: de "Line N.0" ate o proximo "Line" ou ate o total
    partes = re.split(r"\n?Line\s+(\d+\.\d+)\s*", texto)
    for i in range(1, len(partes), 2):
        num_linha, bloco = partes[i], partes[i + 1]
        fim = re.search(r"\n\s*(?:[\d,]+\s+)?USD\s+[\d,]+\.\d+|\n\s*Total\s+USD|\nTracking", bloco)
        if fim:
            bloco = bloco[:fim.start()]
        ls = [x.strip() for x in bloco.replace("Fisia sku code", "\nFisia sku code\n").split("\n") if x.strip()]
        toks = " ".join(ls).split()
        lin: dict[str, Any] = {"linha": num_linha, "hs": "", "origem": "", "item": "", "sku": "", "descricao": "",
                               "composicao": "", "qtd": None, "preco": None, "total": None}
        # numeros finais: quantidade, preco unitario, total da linha
        m = re.search(r"([\d,]+)\s+([\d,]*\d\.\d+)\s+([\d,]+\.\d{2})\s*$", " ".join(ls))
        if m:
            lin["qtd"], lin["preco"], lin["total"] = _num(m.group(1)), _num(m.group(2)), _num(m.group(3))
        hs = next((t for t in toks if HS_RE.match(t)), "")
        lin["hs"] = hs
        if hs:
            depois = toks[toks.index(hs) + 1:]
            org = []
            for t in depois:
                if ITEM_RE.match(t):
                    break
                org.append(t)
            lin["origem"] = " ".join(org).title()
        lin["item"] = next((t for t in toks if ITEM_RE.match(t)), "")
        if "Fisia sku code" in ls:
            k = ls.index("Fisia sku code")
            resto = ls[k + 1:]
            if resto:
                lin["sku"] = resto[0].split()[0]
                corpo = [resto[0][len(lin["sku"]):].strip()] + resto[1:]
                corpo = [x for x in corpo if x]
                if m and corpo:  # tira os numeros finais do corpo
                    ult = " ".join(corpo)
                    ult = ult[:ult.rfind(m.group(1), 0, len(ult) - len(m.group(2)) - len(m.group(3)))].strip() if m.group(1) in ult else ult
                    corpo = [ult]
                txt = " ".join(corpo)
                p = re.search(r"(?:\b[A-Z]+:\s*)?\d+(?:\.\d+)?\s*%", txt)
                lin["descricao"] = (txt[:p.start()] if p else txt).strip()
                lin["composicao"] = (txt[p.start():] if p else "").strip()
        ci["linhas"].append(lin)
    # travas
    if not ci["invoice"]:
        ci["erros"].append("número da invoice não lido")
    if not re.fullmatch(r"48\d{8}", ci["pedido"] or ""):
        ci["erros"].append("pedido Fisia (CUST PO) não lido")
    if not ci["linhas"]:
        ci["erros"].append("nenhuma linha de item lida")
    for lin in ci["linhas"]:
        if None in (lin["qtd"], lin["preco"], lin["total"]) or not lin["item"]:
            ci["erros"].append(f"linha {lin['linha']}: item, quantidade, preço ou total não lido")
        elif abs(lin["qtd"] * lin["preco"] - lin["total"]) > max(TOL_VALOR, 0.0006 * lin["total"]):
            ci["erros"].append(f"linha {lin['linha']}: quantidade × preço ({_br(lin['qtd'] * lin['preco'], 2)}) diferente do total ({_br(lin['total'], 2)})")
    soma = round(sum(x["total"] or 0 for x in ci["linhas"]), 2)
    if ci["total"] is None:
        ci["erros"].append("total da invoice não lido")
    elif ci["linhas"] and abs(soma - ci["total"]) > TOL_VALOR:
        ci["erros"].append(f"soma das linhas ({_br(soma, 2)}) diferente do total da invoice ({_br(ci['total'], 2)})")
    for k, rot in (("caixas", "caixas"), ("peso_bruto", "peso bruto"), ("peso_liquido", "peso líquido")):
        if ci[k] is None:
            ci["erros"].append(f"{rot} não lido")
    return ci


# ---------------------------------------------------------------- Packing List (Packing Slip)
PL_LINHA = re.compile(r"^\s*([A-Z]\.[A-Z0-9]+(?:\.[A-Z0-9]+){2,5})\s+(.*?)\s+(\d+\.\d+)\s+([A-Z]{2,3})\s+([\d,]+)\s+([\d,]+)(?:\s+([\d,]*\.\d+))?(?:\s+([\d,]*\.\d+))?\s*$")


def ler_pl(texto_layout: str) -> dict[str, Any]:
    t = texto_layout
    g = lambda p: (m.group(1).strip() if (m := re.search(p, t)) else "")  # noqa: E731
    pl: dict[str, Any] = {"pedido": g(r"PO Number:\s*(\d+)"), "ordem": g(r"Order Number:\s*(\d+)"),
                          "entrega": g(r"Delivery Name:\s*(\d+)"), "coleta": re.sub(r"\s+", "", g(r"Pick Up Date:\s*([0-9A-Z -]+?)\s{2,}")),
                          "frete": g(r"Freight Terms:\s*(\S+)"), "linhas": [], "erros": []}
    tot = re.search(r"TOTAL\s+([\d,]+)\s+([\d,]+)\s+([\d,]*\.\d+)\s+([\d,]*\.\d+)", t)
    pl["qtd_pedida"], pl["qtd_total"] = (_num(tot.group(1)), _num(tot.group(2))) if tot else (None, None)
    pl["peso_total"], pl["volume_total"] = (_num(tot.group(3)), _num(tot.group(4))) if tot else (None, None)
    rod = re.search(r"Total Weight\s+Total Number of Cartons[^\n]*\n\s*\n?\s*([\d,]*\.\d+)\s+([\d,]+)", t)
    pl["caixas"] = _num(rod.group(2)) if rod else None
    if rod and pl["peso_total"] is None:
        pl["peso_total"] = _num(rod.group(1))
    atual = None
    corpo = t.split("Item No.", 1)[1] if "Item No." in t else t
    for ln in corpo.split("\n"):
        if re.match(r"^\s*TOTAL\b", ln) or "Total Weight" in ln:
            break
        m = PL_LINHA.match(ln)
        if m:
            atual = {"item": m.group(1), "descricao": m.group(2).strip(), "linha": m.group(3), "unidade": m.group(4),
                     "qtd_pedida": _num(m.group(5)), "qtd": _num(m.group(6)), "peso": _num(m.group(7)), "volume": _num(m.group(8))}
            pl["linhas"].append(atual)
        elif atual and ln.strip() and not re.search(r"\d+\.\d+\s+[A-Z]{2,3}\s+\d", ln):
            # descricao que continua na linha de baixo (coluna da descricao)
            atual["descricao"] = (atual["descricao"] + " " + ln.strip()).strip() if len(ln) - len(ln.lstrip()) > 10 else atual["descricao"]
    if not re.fullmatch(r"48\d{8}", pl["pedido"] or ""):
        pl["erros"].append("pedido Fisia (PO Number) não lido")
    if not pl["ordem"]:
        pl["erros"].append("número da ordem (Order Number) não lido")
    if not pl["linhas"]:
        pl["erros"].append("nenhuma linha de item lida")
    soma = sum(x["qtd"] or 0 for x in pl["linhas"])
    if pl["qtd_total"] is None:
        pl["erros"].append("total de peças não lido")
    elif pl["linhas"] and abs(soma - pl["qtd_total"]) > 0.5:
        pl["erros"].append(f"soma das linhas ({_br(soma, 0)}) diferente do total do packing list ({_br(pl['qtd_total'], 0)})")
    if pl["caixas"] is None:
        pl["erros"].append("total de caixas não lido")
    return pl


# ---------------------------------------------------------------- planilha resumo da JR (SHIPMENT DATA)
def _pesos_por_pedido(wb: Any) -> dict[str, float]:
    """Aba de peso liquido por pedido (tabela dinamica "NET WEIGHTS PER CUST PO": pedido | Sum of Net Weight). E o numero que
    vai na CI (o peso unitario x quantidade da aba SHIPMENT nao bate com a CI)."""
    for ws in wb.worksheets:
        if "NET WEIGHT" not in ws.title.upper():
            continue
        out = {}
        for r in ws.iter_rows(values_only=True):
            if len(r) >= 2 and re.fullmatch(r"48\d{8}", str(r[0] or "").split(".")[0]) and _num(r[1]) is not None:
                out[str(r[0]).split(".")[0]] = round(_num(r[1]), 3)
        if out:
            return out
    return {}


def ler_resumo(dados: bytes) -> dict[str, Any] | None:
    import openpyxl
    wb = openpyxl.load_workbook(io.BytesIO(dados), read_only=True, data_only=True)
    try:
        pesos = _pesos_por_pedido(wb)
        for ws in wb.worksheets:
            it = ws.iter_rows(values_only=True)
            for cab in it:
                cab = [str(c or "").strip().upper() for c in cab]
                if "CUST PO NUMBER" in cab and "ORDER NUMBER" in cab:
                    break
            else:
                continue
            ix = {c: i for i, c in enumerate(cab) if c}
            v = lambda r, c: (r[ix[c]] if c in ix and ix[c] < len(r) else None)  # noqa: E731
            linhas = []
            for r in it:
                if not v(r, "ORDER NUMBER"):
                    continue
                qtd = _num(v(r, "ORDERED QUANTITY"))
                total_ci = _num(v(r, "TOTAL ON CI"))
                if total_ci is None:
                    total_ci = round((_num(v(r, "TOTAL AMOUNT")) or 0) + (_num(v(r, "HANDLING CHARGES")) or 0), 2)
                pu = _num(v(r, "NET WEIGHT PER UNIT"))
                linhas.append({"ordem": str(v(r, "ORDER NUMBER")).split(".")[0], "pedido": str(v(r, "CUST PO NUMBER")).split(".")[0],
                               "linha": str(v(r, "LINE NUMBER") or ""), "item": str(v(r, "ITEM") or ""),
                               "sku": str(v(r, "FISIA SKU CODE") or ""), "fabricante": str(v(r, "FACTORY CONFIRMATION FROM DC") or ""),
                               "descricao": str(v(r, "DESCRIPTION") or ""), "qtd": qtd, "preco": _num(v(r, "UNIT PRICE")),
                               "valor": _num(v(r, "TOTAL AMOUNT")), "handling": _num(v(r, "HANDLING CHARGES")), "total_ci": total_ci,
                               "peso_liquido": round(pu * qtd, 3) if pu is not None and qtd is not None else None,
                               "cbm": _num(v(r, "APPROX TOTAL CBM")), "status": str(v(r, "RESERVATION STATUS") or "")})
            return {"aba": ws.title, "linhas": linhas, "peso_liquido_pedido": pesos}
    finally:
        wb.close()
    return None


# ---------------------------------------------------------------- pasta do processo
def arquivos_da_pasta(pasta: Path) -> list[dict[str, Any]]:
    """PDFs (soltos e dentro dos .zip) e planilhas da pasta, sem entrar em subpastas que nao sejam do zip."""
    out = []
    for f in sorted(pasta.rglob("*")):
        if not f.is_file():
            continue
        st = f.stat()
        rel = f.relative_to(pasta).as_posix()
        out.append({"rel": rel, "nome": f.name, "tam": st.st_size, "mod": datetime.fromtimestamp(st.st_mtime).isoformat(timespec="seconds")})
    return out


def assinatura(arqs: list[dict[str, Any]]) -> str:
    return hashlib.sha1((f"v{VERSAO}|" + "|".join(f"{a['rel']}:{a['tam']}:{a['mod']}" for a in arqs)).encode()).hexdigest()


def _pdfs(pasta: Path, arqs: list[dict[str, Any]]):
    for a in arqs:
        n = a["nome"].lower()
        caminho = pasta / a["rel"]
        if n.endswith(".pdf"):
            yield a["rel"], caminho.read_bytes()
        elif n.endswith(".zip"):
            with zipfile.ZipFile(caminho) as zf:
                for info in zf.infolist():
                    if info.filename.lower().endswith(".pdf") and not info.is_dir() and info.file_size < 30_000_000:
                        yield f"{a['rel']} › {Path(info.filename).name}", zf.read(info)


def ler_processo(pasta: Path, arqs: list[dict[str, Any]] | None = None) -> dict[str, Any]:
    arqs = arqs if arqs is not None else arquivos_da_pasta(pasta)
    cis: list[dict[str, Any]] = []
    pls: list[dict[str, Any]] = []
    outros: list[dict[str, Any]] = []
    for nome, dados in _pdfs(pasta, arqs):
        base = Path(nome.split(" › ")[-1]).stem
        try:
            t = _txt_pdf(dados)
        except Exception as exc:  # noqa: BLE001
            outros.append({"arquivo": nome, "motivo": f"PDF não abre ({type(exc).__name__})"})
            continue
        num_nome = (re.match(r"\s*(\d{5,})", base) or [None, ""])[1]
        if "Commercial Invoice" in t or "INVOICE NUMBER" in t:
            ci = ler_ci(t)
            ci["arquivo"] = nome
            if num_nome and ci["invoice"] and num_nome != ci["invoice"]:
                ci["erros"].append(f"número no PDF ({ci['invoice']}) diferente do nome do arquivo ({num_nome})")
            cis.append(ci)
        elif "Packing Slip" in t or "Packing List" in t.title():
            pl = ler_pl(_txt_pdf(dados, layout=True))
            pl["arquivo"] = nome
            if num_nome and pl["ordem"] and num_nome != pl["ordem"]:
                pl["erros"].append(f"número no PDF ({pl['ordem']}) diferente do nome do arquivo ({num_nome})")
            pls.append(pl)
        elif not t.strip():
            outros.append({"arquivo": nome, "motivo": "PDF sem texto (imagem): conferir à mão"})
        else:
            outros.append({"arquivo": nome, "motivo": "não é Invoice nem Packing List"})
    resumo = None
    for a in arqs:
        if a["nome"].lower().endswith((".xlsx", ".xlsm")) and not a["nome"].startswith("~$"):
            try:
                r = ler_resumo((pasta / a["rel"]).read_bytes())
            except Exception:  # noqa: BLE001
                r = None
            if r:
                resumo = {**r, "arquivo": a["rel"]}
                break
    conf = conferir(cis, pls, resumo)
    # PDF que nao abre ou que e so imagem pode ser uma CI/PL escaneada: o processo nunca passa como conferido
    if any(o["motivo"].startswith(("PDF não abre", "PDF sem texto")) for o in outros) and conf["status"] in ("ok", "vazio", "falta", "divergente"):
        conf["status"] = "conferir"
    return {"versao": VERSAO, "lido_em": datetime.now().isoformat(timespec="seconds"), "cis": cis, "pls": pls,
            "outros": outros, "resumo": resumo, **conf}


# ---------------------------------------------------------------- conferencia CI x PL x planilha
def _dif(a: float | None, b: float | None, tol: float) -> bool:
    return a is not None and b is not None and abs(a - b) > tol


def conferir(cis: list[dict], pls: list[dict], resumo: dict | None) -> dict[str, Any]:
    """Uma linha por item de cada pedido (ordem da JR = numero da invoice). r = ok | divergente | conferir | falta."""
    por_ci: dict[str, dict] = {}
    duplicados = []
    for c in cis:
        k = c["invoice"] or c["arquivo"]
        if k in por_ci:
            duplicados.append(k)
        por_ci[k] = c
    por_pl = {(p["ordem"] or p["arquivo"]): p for p in pls}
    res_lin: dict[str, list] = {}
    for r in (resumo or {}).get("linhas", []):
        res_lin.setdefault(r["ordem"], []).append(r)
    ordens = sorted(set(por_ci) | set(por_pl) | set(res_lin))
    quadro = []
    for o in ordens:
        c, p, rs = por_ci.get(o), por_pl.get(o), res_lin.get(o, [])
        obs_ped: list[str] = []
        if not c:
            obs_ped.append("sem Invoice na pasta")
        if not p:
            obs_ped.append("sem Packing List na pasta")
        if resumo and not rs:
            obs_ped.append("pedido fora da planilha resumo")
        if c and c["erros"]:
            obs_ped += [f"CI: {e}" for e in c["erros"]]
        if p and p["erros"]:
            obs_ped += [f"PL: {e}" for e in p["erros"]]
        pedido = (c or {}).get("pedido") or (p or {}).get("pedido") or (rs[0]["pedido"] if rs else "")
        if c and p and c["pedido"] and p["pedido"] and c["pedido"] != p["pedido"]:
            obs_ped.append(f"pedido da CI ({c['pedido']}) diferente do PL ({p['pedido']})")
        if c and rs and c["pedido"] and rs[0]["pedido"] != c["pedido"]:
            obs_ped.append(f"pedido da CI ({c['pedido']}) diferente da planilha ({rs[0]['pedido']})")
        if c and p:
            if _dif(c["caixas"], p["caixas"], 0.5):
                obs_ped.append(f"caixas: CI {_br(c['caixas'], 0)} × PL {_br(p['caixas'], 0)}")
            if _dif(c["peso_bruto"], p["peso_total"], TOL_PESO):
                obs_ped.append(f"peso bruto: CI {_br(c['peso_bruto'], 2)} × PL {_br(p['peso_total'], 2)} kg")
        pesos = (resumo or {}).get("peso_liquido_pedido") or {}
        if c and c["pedido"] in pesos and _dif(c["peso_liquido"], pesos[c["pedido"]], 0.05):
            obs_ped.append(f"peso líquido: CI {_br(c['peso_liquido'], 2)} × planilha (peso por pedido) {_br(pesos[c['pedido']], 2)} kg")
        if c and rs:
            fabs = {r["fabricante"].strip().upper() for r in rs if r["fabricante"]}
            if fabs and c["fabricante"] and c["fabricante"].strip().upper() not in fabs:
                obs_ped.append(f"fabricante: CI {c['fabricante']} × planilha {', '.join(sorted(fabs))}")
        itens = sorted({x["item"] for x in (c or {}).get("linhas", [])} | {x["item"] for x in (p or {}).get("linhas", [])} | {r["item"] for r in rs})
        if not itens:
            itens = [""]
        for it in itens:
            lc = [x for x in (c or {}).get("linhas", []) if x["item"] == it]
            lp = [x for x in (p or {}).get("linhas", []) if x["item"] == it]
            lr = [x for x in rs if x["item"] == it]
            q_ci = sum(x["qtd"] or 0 for x in lc) if lc else None
            q_pl = sum(x["qtd"] or 0 for x in lp) if lp else None
            q_res = sum(x["qtd"] or 0 for x in lr) if lr else None
            v_ci = round(sum(x["total"] or 0 for x in lc), 2) if lc else None
            v_res = round(sum(x["total_ci"] or 0 for x in lr), 2) if lr else None
            obs = list(obs_ped)
            if c and not lc and it:
                obs.append("item fora da CI")
            if p and not lp and it:
                obs.append("item fora do PL")
            if rs and not lr and it:
                obs.append("item fora da planilha")
            if _dif(q_ci, q_pl, 0.5):
                obs.append(f"quantidade: CI {_br(q_ci, 0)} × PL {_br(q_pl, 0)}")
            if _dif(q_ci, q_res, 0.5):
                obs.append(f"quantidade: CI {_br(q_ci, 0)} × planilha {_br(q_res, 0)}")
            if _dif(v_ci, v_res, TOL_VALOR):
                obs.append(f"valor: CI {_br(v_ci, 2)} × planilha (TOTAL ON CI) {_br(v_res, 2)}")
            sku_c = lc[0]["sku"] if lc else ""
            if lc and lr and sku_c and lr[0]["sku"] and sku_c != lr[0]["sku"]:
                obs.append(f"código Fisia: CI {sku_c} × planilha {lr[0]['sku']}")
            erro_doc = bool((c and c["erros"]) or (p and p["erros"]))
            falta = (not c) or (not p) or (resumo is not None and not rs)
            r = "conferir" if erro_doc else ("divergente" if any(not x.startswith(("sem ", "pedido fora")) for x in obs) and obs else ("falta" if falta else "ok"))
            if not erro_doc and falta and r == "divergente" and all(x.startswith(("sem ", "pedido fora", "item fora")) for x in obs):
                r = "falta"
            quadro.append({"ordem": o, "pedido": pedido, "item": it, "sku": sku_c or (lr[0]["sku"] if lr else ""),
                           "descricao": (lc[0]["descricao"] if lc else (lp[0]["descricao"] if lp else (lr[0]["descricao"] if lr else ""))),
                           "q_ci": q_ci, "q_pl": q_pl, "q_res": q_res, "v_ci": v_ci, "v_res": v_res,
                           "preco_ci": lc[0]["preco"] if lc else None, "caixas_ci": (c or {}).get("caixas"), "caixas_pl": (p or {}).get("caixas"),
                           "bruto_ci": (c or {}).get("peso_bruto"), "bruto_pl": (p or {}).get("peso_total"),
                           "liq_ci": (c or {}).get("peso_liquido"), "r": r, "obs": "; ".join(dict.fromkeys(obs))})
    cont = {k: sum(1 for x in quadro if x["r"] == k) for k in ("ok", "divergente", "conferir", "falta")}
    status = "conferir" if cont["conferir"] else "divergente" if cont["divergente"] else "falta" if cont["falta"] else ("ok" if quadro else "vazio")
    return {"quadro": quadro, "contagem": cont, "status": status, "duplicados": sorted(set(duplicados)),
            "totais": {"pedidos": len(ordens), "cis": len(cis), "pls": len(pls),
                       "pecas": sum(x["q_ci"] or 0 for x in quadro), "valor": round(sum(x["v_ci"] or 0 for x in quadro), 2),
                       "caixas": sum(c["caixas"] or 0 for c in cis), "peso_bruto": round(sum(c["peso_bruto"] or 0 for c in cis), 2),
                       "peso_liquido": round(sum(c["peso_liquido"] or 0 for c in cis), 2)}}


# ---------------------------------------------------------------- Excel (a conversao pedida)
ROTULO = {"ok": "Confere", "divergente": "Divergente", "conferir": "Conferir PDF", "falta": "Falta documento"}


def excel(nome_processo: str, d: dict[str, Any]) -> bytes:
    from openpyxl import Workbook
    from openpyxl.styles import Alignment, Font, PatternFill
    wb = Workbook()
    verde, branco = PatternFill("solid", fgColor="003D18"), Font(bold=True, color="FFFFFF")
    cores = {"ok": "E3F1E7", "divergente": "F8DEDA", "conferir": "FBE5D0", "falta": "F6EDCF"}

    def aba(ws, titulo, cab, linhas, larg):
        ws.append([titulo])
        ws.cell(1, 1).font = Font(bold=True, size=12)
        ws.append([])
        ws.append(cab)
        for c in ws[3]:
            c.font, c.fill, c.alignment = branco, verde, Alignment(wrap_text=True, vertical="center")
        for ln in linhas:
            ws.append(ln)
        for i, w in enumerate(larg, 1):
            ws.column_dimensions[ws.cell(3, i).column_letter].width = w
        ws.freeze_panes = "A4"
        if linhas:
            ws.auto_filter.ref = f"A3:{ws.cell(3, len(cab)).column_letter}{ws.max_row}"

    ws = wb.active
    ws.title = "Conferência"
    aba(ws, f"JR 286 · {nome_processo} · CI × Packing List × planilha resumo (lido em {d.get('lido_em', '')[:16].replace('T', ' ')})",
        ["Resultado", "Invoice / ordem JR", "Pedido Fisia", "Item", "Código Fisia", "Descrição", "Qtd CI", "Qtd PL", "Qtd planilha",
         "Valor CI (US$)", "Valor planilha TOTAL ON CI (US$)", "Preço unit. CI (US$)", "Caixas CI", "Caixas PL", "Peso bruto CI (kg)",
         "Peso bruto PL (kg)", "Peso líquido CI (kg)", "Observação"],
        [[ROTULO.get(x["r"], x["r"]), x["ordem"], x["pedido"], x["item"], x["sku"], x["descricao"], x["q_ci"], x["q_pl"], x["q_res"],
          x["v_ci"], x["v_res"], x["preco_ci"], x["caixas_ci"], x["caixas_pl"], x["bruto_ci"], x["bruto_pl"], x["liq_ci"], x["obs"]]
         for x in d["quadro"]],
        (16, 14, 13, 20, 18, 40, 9, 9, 10, 12, 14, 11, 9, 9, 11, 11, 11, 60))
    for row in ws.iter_rows(min_row=4):
        r = next((k for k, v in ROTULO.items() if v == row[0].value), "")
        if r in cores:
            row[0].fill = PatternFill("solid", fgColor=cores[r])
    ci_rows = []
    for c in d["cis"]:
        for ln in c["linhas"] or [{}]:
            ci_rows.append([c["invoice"], c["pedido"], c["data"], c["incoterm"], ln.get("linha"), ln.get("hs"), ln.get("origem"), ln.get("item"),
                            ln.get("sku"), ln.get("descricao"), ln.get("composicao"), ln.get("qtd"), ln.get("preco"), ln.get("total"),
                            c["total"], c["caixas"], c["peso_bruto"], c["peso_liquido"], c["fabricante"], c["endereco_fabricante"],
                            c["pagamento"], c["arquivo"], "; ".join(c["erros"])])
    aba(wb.create_sheet("Invoice (CI)"), "Invoice convertida (uma linha por item)",
        ["Invoice", "Pedido Fisia (CUST PO)", "Data de emissão", "Incoterm", "Linha", "Harmonized Code", "País de origem", "Item",
         "Código Fisia (SKU)", "Descrição", "Composição", "Qtd", "Preço unit. (US$)", "Total da linha (US$)", "Total da invoice (US$)",
         "Caixas", "Peso bruto (kg)", "Peso líquido (kg)", "Fabricante", "Endereço do fabricante", "Pagamento", "Arquivo", "Leitura"],
        ci_rows, (11, 13, 11, 20, 6, 14, 11, 20, 18, 42, 36, 8, 10, 12, 12, 8, 10, 10, 34, 50, 30, 34, 30))
    pl_rows = []
    for p in d["pls"]:
        for ln in p["linhas"] or [{}]:
            pl_rows.append([p["ordem"], p["pedido"], p["entrega"], p["coleta"], p["frete"], ln.get("linha"), ln.get("item"), ln.get("descricao"),
                            ln.get("unidade"), ln.get("qtd_pedida"), ln.get("qtd"), ln.get("peso"), ln.get("volume"), p["qtd_total"],
                            p["caixas"], p["peso_total"], p["volume_total"], p["arquivo"], "; ".join(p["erros"])])
    aba(wb.create_sheet("Packing List"), "Packing List convertido (uma linha por item)",
        ["Ordem JR (invoice)", "Pedido Fisia (PO Number)", "Delivery", "Coleta (Pick Up Date)", "Frete", "Linha", "Item", "Descrição", "Unidade",
         "Qtd pedida", "Qtd embarcada", "Peso da linha (kg)", "Volume da linha", "Total de peças", "Caixas", "Peso total (kg)",
         "Volume total", "Arquivo", "Leitura"],
        pl_rows, (12, 13, 11, 12, 10, 6, 20, 40, 8, 10, 11, 11, 10, 10, 8, 11, 10, 34, 30))
    if d.get("resumo"):
        rr = d["resumo"]
        aba(wb.create_sheet("Planilha resumo"), f"Planilha resumo da JR usada na conferência: {rr.get('arquivo', '')} (aba {rr.get('aba', '')})",
            ["Ordem JR", "Pedido Fisia", "Linha", "Item", "Código Fisia", "Descrição", "Qtd", "Preço (US$)", "Valor (US$)", "Handling (US$)",
             "TOTAL ON CI (US$)", "Peso líquido (kg)", "CBM", "Fabricante", "Reserva"],
            [[r["ordem"], r["pedido"], r["linha"], r["item"], r["sku"], r["descricao"], r["qtd"], r["preco"], r["valor"], r["handling"],
              r["total_ci"], r["peso_liquido"], r["cbm"], r["fabricante"], r["status"]] for r in rr["linhas"]],
            (11, 13, 6, 20, 18, 40, 8, 10, 12, 11, 12, 11, 8, 34, 12))
    arq = [[c["arquivo"], "Invoice", "Lido" if not c["erros"] else "Conferir: " + "; ".join(c["erros"])] for c in d["cis"]]
    arq += [[p["arquivo"], "Packing List", "Lido" if not p["erros"] else "Conferir: " + "; ".join(p["erros"])] for p in d["pls"]]
    arq += [[o["arquivo"], "Outro", o["motivo"]] for o in d["outros"]]
    aba(wb.create_sheet("Arquivos lidos"), "Cada PDF da pasta e o resultado da leitura", ["Arquivo", "Tipo", "Leitura"], arq, (50, 20, 80))
    for w in wb.worksheets:  # texto que comeca com "=" nunca vira formula
        for row in w.iter_rows():
            for c in row:
                if isinstance(c.value, str) and c.value[:1] in ("=", "+", "-", "@") and len(c.value) > 1:
                    c.value = "'" + c.value
    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()
