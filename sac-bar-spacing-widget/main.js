/*
 * SAC Custom Widget: Balkendiagramm mit frei wählbaren Abständen je Kennzahl
 *
 * Je Kennzahl (Reihenfolge wie im Builder unter "Kennzahlen") kann eingestellt werden:
 *   gap       Abstand zum vorherigen Balken in % der Balkenbreite (negativ = Überlappung)
 *   width     relative Balkenbreite in % (100 = Standard)
 *   overlay   true = Balken wird zentriert über den vorherigen gelegt (z. B. Netto in Brutto)
 *   color     Farbe (Hex)
 *   label     abweichender Legendentext (optional)
 *   showLabel Datenbeschriftung für diese Kennzahl anzeigen (Standard true)
 */
(function () {
  "use strict";

  var DEFAULT_COLORS = ["#1F4E79", "#7F8C9A", "#C3CCD6", "#C55A11", "#F4B183", "#548235", "#A9D18E", "#7030A0"];
  var NS = "http://www.w3.org/2000/svg";

  var DEFAULTS = {
    title: "",
    orientation: "vertical",
    measureSettings: "[]",
    defaultGap: 10,
    categoryGap: 30,
    maxBarWidth: 60,
    showDataLabels: true,
    showLegend: true,
    legendPosition: "bottom",
    showGrid: true,
    decimals: 1,
    scale: "auto",
    numberLocale: "de-DE",
    fontSize: 12
  };

  var tpl = document.createElement("template");
  tpl.innerHTML =
    "<style>" +
    ":host{display:block;width:100%;height:100%;font-family:'72','72full',Arial,Helvetica,sans-serif;color:#32363a;}" +
    ".root{position:relative;width:100%;height:100%;overflow:hidden;}" +
    "svg{display:block;width:100%;height:100%;}" +
    ".msg{position:absolute;inset:0;display:none;align-items:center;justify-content:center;text-align:center;padding:16px;color:#6a6d70;font-size:13px;}" +
    ".tip{position:absolute;pointer-events:none;display:none;background:#fff;border:1px solid #d9d9d9;border-radius:4px;box-shadow:0 2px 8px rgba(0,0,0,.15);padding:6px 8px;font-size:12px;white-space:nowrap;z-index:2;}" +
    ".tip b{display:block;margin-bottom:2px;}" +
    ".tip i{display:inline-block;width:10px;height:10px;margin-right:6px;vertical-align:-1px;border-radius:2px;}" +
    ".bar{cursor:pointer;}" +
    ".bar:hover{filter:brightness(1.12);}" +
    "</style>" +
    "<div class='root'><svg></svg><div class='msg'></div><div class='tip'></div></div>";

  function num(v, d) {
    var n = typeof v === "string" && v.trim() !== "" ? Number(v) : v;
    return typeof n === "number" && isFinite(n) ? n : d;
  }

  function el(name, attrs, parent) {
    var e = document.createElementNS(NS, name);
    for (var k in attrs) if (attrs[k] !== undefined && attrs[k] !== null) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }

  function niceStep(range, targetTicks) {
    var rough = range / Math.max(1, targetTicks);
    var pow = Math.pow(10, Math.floor(Math.log10(rough)));
    var f = rough / pow;
    var nf = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10;
    return nf * pow;
  }

  var measureCanvas = document.createElement("canvas").getContext("2d");
  function textWidth(text, fontSize, bold) {
    measureCanvas.font = (bold ? "bold " : "") + fontSize + "px Arial, Helvetica, sans-serif";
    return measureCanvas.measureText(String(text)).width;
  }

  function truncate(text, maxWidth, fontSize) {
    text = String(text);
    if (textWidth(text, fontSize) <= maxWidth) return text;
    while (text.length > 1 && textWidth(text + "…", fontSize) > maxWidth) text = text.slice(0, -1);
    return text + "…";
  }

  function keyIndex(k) {
    var m = /_(\d+)$/.exec(k);
    return m ? parseInt(m[1], 10) : 0;
  }

  class BarSpacingChart extends HTMLElement {
    constructor() {
      super();
      this._shadow = this.attachShadow({ mode: "open" });
      this._shadow.appendChild(tpl.content.cloneNode(true));
      this._svg = this._shadow.querySelector("svg");
      this._msg = this._shadow.querySelector(".msg");
      this._tip = this._shadow.querySelector(".tip");
      this._props = Object.assign({}, DEFAULTS);
      this._selection = { category: "", measure: "", value: 0 };
      this._renderPending = false;
    }

    connectedCallback() {
      if (window.ResizeObserver && !this._ro) {
        this._ro = new ResizeObserver(() => this._scheduleRender());
        this._ro.observe(this);
      }
      this._scheduleRender();
    }

    disconnectedCallback() {
      if (this._ro) { this._ro.disconnect(); this._ro = null; }
    }

    /* ---------- SAC-Lebenszyklus ---------- */
    onCustomWidgetBeforeUpdate(changedProperties) {
      this._props = Object.assign({}, this._props, changedProperties);
    }

    onCustomWidgetAfterUpdate(changedProperties) {
      if (changedProperties && changedProperties.dataBinding) this._dataBinding = changedProperties.dataBinding;
      this._scheduleRender();
    }

    onCustomWidgetResize() { this._scheduleRender(); }
    onCustomWidgetDestroy() { this.disconnectedCallback(); }

    /* ---------- Skript-API ---------- */
    _settingsArray() {
      try {
        var a = JSON.parse(this._props.measureSettings || "[]");
        return Array.isArray(a) ? a : [];
      } catch (e) { return []; }
    }

    _updateMeasure(index, patch) {
      index = Math.max(0, Math.floor(num(index, 0)));
      var arr = this._settingsArray();
      while (arr.length <= index) arr.push({});
      arr[index] = Object.assign({}, arr[index] || {}, patch);
      this._setProps({ measureSettings: JSON.stringify(arr) });
    }

    _setProps(props) {
      this._props = Object.assign({}, this._props, props);
      this.dispatchEvent(new CustomEvent("propertiesChanged", { detail: { properties: props } }));
      this._scheduleRender();
    }

    setMeasureGap(index, gap) { this._updateMeasure(index, { gap: num(gap, 0) }); }
    setMeasureWidth(index, width) { this._updateMeasure(index, { width: num(width, 100) }); }
    setMeasureOverlay(index, overlay) { this._updateMeasure(index, { overlay: !!overlay }); }
    setMeasureColor(index, color) { this._updateMeasure(index, { color: String(color) }); }
    setMeasureSettings(settings) { this._setProps({ measureSettings: String(settings) }); }
    getMeasureSettings() { return this._props.measureSettings || "[]"; }
    setCategoryGap(gap) { this._setProps({ categoryGap: num(gap, 30) }); }
    getSelectedCategory() { return this._selection.category; }
    getSelectedMeasure() { return this._selection.measure; }
    getSelectedValue() { return this._selection.value; }

    /* ---------- Daten ---------- */
    _measureCfg(i, arr) {
      var s = arr[i] || {};
      return {
        label: s.label || "",
        color: s.color || DEFAULT_COLORS[i % DEFAULT_COLORS.length],
        width: Math.max(1, num(s.width, 100)),
        gap: num(s.gap, num(this._props.defaultGap, 10)),
        overlay: !!s.overlay && i > 0,
        showLabel: s.showLabel !== false
      };
    }

    _readData() {
      var db = this._dataBinding || this.dataBinding;
      if (!db) return { error: "Bitte im Builder eine Datenquelle, Dimension(en) und Kennzahlen zuordnen." };
      if (db.state && db.state !== "success") return { error: db.state === "loading" ? "Daten werden geladen …" : "Keine Daten verfügbar." };
      var md = db.metadata || {};
      var dimKeys = Object.keys(md.dimensions || {});
      var meaKeys = Object.keys(md.mainStructureMembers || {});
      if (md.feeds) {
        if (md.feeds.dimensions && md.feeds.dimensions.values) dimKeys = md.feeds.dimensions.values.slice();
        if (md.feeds.measures && md.feeds.measures.values) meaKeys = md.feeds.measures.values.slice();
      } else {
        dimKeys.sort(function (a, b) { return keyIndex(a) - keyIndex(b); });
        meaKeys.sort(function (a, b) { return keyIndex(a) - keyIndex(b); });
      }
      if (!meaKeys.length) return { error: "Bitte mindestens eine Kennzahl zuordnen." };

      var measures = meaKeys.map(function (k) {
        var m = (md.mainStructureMembers || {})[k] || {};
        return { key: k, name: m.label || m.description || m.id || k };
      });

      var categories = [];
      var catIndex = {};
      (db.data || []).forEach(function (row) {
        var id = dimKeys.map(function (k) { return row[k] ? row[k].id : ""; }).join("|");
        var label = dimKeys.map(function (k) { return row[k] ? (row[k].label || row[k].id) : ""; }).join(" / ") || "Gesamt";
        var c = catIndex[id];
        if (!c) {
          c = { id: id, label: label, values: {} };
          catIndex[id] = c;
          categories.push(c);
        }
        meaKeys.forEach(function (k) {
          var cell = row[k];
          if (!cell || cell.raw === null || cell.raw === undefined || cell.raw === "") return;
          var v = Number(cell.raw);
          if (!isFinite(v)) return;
          c.values[k] = (c.values[k] || 0) + v;
        });
      });
      if (!categories.length) return { error: "Keine Daten für die aktuelle Auswahl." };
      return { measures: measures, categories: categories };
    }

    /* ---------- Formatierung ---------- */
    _scaleInfo(maxAbs) {
      var s = this._props.scale;
      if (s === "auto") s = maxAbs >= 1e9 ? "billion" : maxAbs >= 1e6 ? "million" : maxAbs >= 1e4 ? "thousand" : "none";
      switch (s) {
        case "thousand": return { div: 1e3, suffix: "Tsd." };
        case "million": return { div: 1e6, suffix: "Mio." };
        case "billion": return { div: 1e9, suffix: "Mrd." };
        default: return { div: 1, suffix: "" };
      }
    }

    _fmt(v, scale, decimals) {
      var nf;
      try {
        nf = new Intl.NumberFormat(this._props.numberLocale || "de-DE", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
      } catch (e) {
        nf = new Intl.NumberFormat("de-DE", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
      }
      return nf.format(v / scale.div) + (scale.suffix ? " " + scale.suffix : "");
    }

    /* ---------- Rendering ---------- */
    _scheduleRender() {
      if (this._renderPending) return;
      this._renderPending = true;
      requestAnimationFrame(() => { this._renderPending = false; this._render(); });
    }

    _showMessage(text) {
      while (this._svg.firstChild) this._svg.removeChild(this._svg.firstChild);
      this._msg.textContent = text;
      this._msg.style.display = "flex";
    }

    _render() {
      var W = this.clientWidth || num(this._props.width, 640);
      var H = this.clientHeight || num(this._props.height, 400);
      if (W < 40 || H < 40) return;

      var data = this._readData();
      if (data.error) { this._showMessage(data.error); return; }
      this._msg.style.display = "none";

      var p = this._props;
      var fs = Math.max(8, num(p.fontSize, 12));
      var horizontal = p.orientation === "horizontal";
      var settings = this._settingsArray();
      var cfgs = data.measures.map((m, i) => this._measureCfg(i, settings));
      var measures = data.measures.map(function (m, i) {
        return Object.assign({}, m, cfgs[i], { label: cfgs[i].label || m.name });
      });
      var cats = data.categories;
      var decimals = Math.max(0, Math.min(6, Math.floor(num(p.decimals, 1))));

      var svg = this._svg;
      while (svg.firstChild) svg.removeChild(svg.firstChild);
      svg.setAttribute("viewBox", "0 0 " + W + " " + H);

      // --- Wertebereich ---
      var vmin = 0, vmax = 0;
      cats.forEach(function (c) {
        measures.forEach(function (m) {
          var v = c.values[m.key];
          if (v === undefined) return;
          vmin = Math.min(vmin, v); vmax = Math.max(vmax, v);
        });
      });
      if (vmin === vmax) vmax = vmin + 1;
      var scale = this._scaleInfo(Math.max(Math.abs(vmin), Math.abs(vmax)));

      // --- Rahmenlayout: Titel & Legende ---
      var top = 8, bottom = 8, left = 8, right = 12;
      if (p.title) {
        el("text", { x: 8, y: 8 + fs * 1.2, "font-size": fs * 1.25, "font-weight": "bold", fill: "#32363a" }, svg).textContent = p.title;
        top += fs * 1.6 + 6;
      }

      var legendLines = [];
      if (p.showLegend) {
        var line = [], lw = 0, maxW = W - 16;
        measures.forEach(function (m) {
          var iw = 14 + textWidth(m.label, fs) + 18;
          if (line.length && lw + iw > maxW) { legendLines.push({ items: line, width: lw }); line = []; lw = 0; }
          line.push({ m: m, w: iw }); lw += iw;
        });
        if (line.length) legendLines.push({ items: line, width: lw });
        var legendH = legendLines.length * (fs + 8) + 4;
        var ly0;
        if (p.legendPosition === "top") { ly0 = top; top += legendH; }
        else { ly0 = H - legendH - 4; bottom += legendH; }
        legendLines.forEach(function (ln, li) {
          var x = 8, y = ly0 + li * (fs + 8) + fs / 2 + 4;
          ln.items.forEach(function (it) {
            el("rect", { x: x, y: y - 5, width: 10, height: 10, rx: 2, fill: it.m.color }, svg);
            el("text", { x: x + 14, y: y + fs * 0.35, "font-size": fs, fill: "#32363a" }, svg).textContent = it.m.label;
            x += it.w;
          });
        });
      }

      // --- Achsenticks ---
      var plotLenGuess = horizontal ? W * 0.6 : H * 0.6;
      var step = niceStep(vmax - vmin, Math.max(2, Math.round(plotLenGuess / 50)));
      var t0 = Math.floor(vmin / step) * step, t1 = Math.ceil(vmax / step) * step;
      var ticks = [];
      for (var t = t0; t <= t1 + step / 2; t += step) ticks.push(Math.abs(t) < step / 1e6 ? 0 : t);
      var tickDec = 0, sv = step / scale.div;
      while (tickDec < 6 && Math.abs(Math.round(sv * Math.pow(10, tickDec)) - sv * Math.pow(10, tickDec)) > 1e-6) tickDec++;
      var fmtTick = (v) => this._fmt(v, scale, tickDec);
      var fmtVal = (v) => this._fmt(v, scale, decimals);

      var showLabels = !!p.showDataLabels;
      var maxValLabelW = 0;
      if (showLabels) {
        cats.forEach(function (c) {
          measures.forEach(function (m) {
            if (m.showLabel && c.values[m.key] !== undefined) maxValLabelW = Math.max(maxValLabelW, textWidth(fmtVal(c.values[m.key]), fs - 1));
          });
        });
      }

      var plot;
      if (!horizontal) {
        var tickW = Math.max.apply(null, ticks.map(function (v) { return textWidth(fmtTick(v), fs - 1); }));
        left += tickW + 8;
        bottom += fs + 10;
        if (showLabels) { top += fs + 4; if (vmin < 0) bottom += fs + 4; }
        plot = { x: left, y: top, w: W - left - right, h: H - top - bottom };
      } else {
        var catW = Math.max.apply(null, cats.map(function (c) { return textWidth(c.label, fs); }));
        left += Math.min(catW, W * 0.3) + 10;
        bottom += fs + 10;
        if (showLabels) { right += maxValLabelW + 6; if (vmin < 0) left += maxValLabelW + 6; }
        plot = { x: left, y: top, w: W - left - right, h: H - top - bottom };
      }
      if (plot.w < 20 || plot.h < 20) { this._showMessage("Zu wenig Platz für das Diagramm."); return; }

      // Wertachse -> Pixel
      var vLen = horizontal ? plot.w : plot.h;
      var vPos = function (v) {
        var r = (v - t0) / (t1 - t0);
        return horizontal ? plot.x + r * vLen : plot.y + plot.h - r * vLen;
      };

      // --- Gitter & Wertachse ---
      var gAxis = el("g", {}, svg);
      ticks.forEach(function (v) {
        var pos = vPos(v);
        if (p.showGrid || v === 0) {
          if (horizontal) el("line", { x1: pos, x2: pos, y1: plot.y, y2: plot.y + plot.h, stroke: v === 0 ? "#89919a" : "#e5e5e5", "stroke-width": 1, "shape-rendering": "crispEdges" }, gAxis);
          else el("line", { x1: plot.x, x2: plot.x + plot.w, y1: pos, y2: pos, stroke: v === 0 ? "#89919a" : "#e5e5e5", "stroke-width": 1, "shape-rendering": "crispEdges" }, gAxis);
        }
        var tx = horizontal
          ? el("text", { x: pos, y: plot.y + plot.h + fs + 4, "text-anchor": "middle", "font-size": fs - 1, fill: "#6a6d70" }, gAxis)
          : el("text", { x: plot.x - 6, y: pos + (fs - 1) * 0.35, "text-anchor": "end", "font-size": fs - 1, fill: "#6a6d70" }, gAxis);
        tx.textContent = fmtTick(v);
      });

      // --- Gruppengeometrie in Einheiten der Basisbreite ---
      var pos = [], maxRight = 0, minLeft = 0;
      measures.forEach(function (m, i) {
        var w = m.width / 100, l;
        if (i === 0) l = 0;
        else if (m.overlay) { var prev = pos[i - 1]; l = prev.l + prev.w / 2 - w / 2; }
        else l = maxRight + m.gap / 100;
        pos.push({ l: l, w: w });
        maxRight = i === 0 ? l + w : Math.max(maxRight, l + w);
        minLeft = Math.min(minLeft, l);
      });
      var extent = Math.max(0.0001, maxRight - minLeft);

      var cLen = horizontal ? plot.h : plot.w;
      var band = cLen / cats.length;
      var avail = band * (1 - Math.max(0, Math.min(95, num(p.categoryGap, 30))) / 100);
      var unit = avail / extent;
      var maxBW = num(p.maxBarWidth, 0);
      if (maxBW > 0) unit = Math.min(unit, maxBW);
      var groupLen = extent * unit;

      var zero = vPos(0);
      var gBars = el("g", {}, svg);
      var gLabels = el("g", {}, svg);
      var self = this;

      cats.forEach(function (c, ci) {
        var bandStart = (horizontal ? plot.y : plot.x) + ci * band;
        var origin = bandStart + (band - groupLen) / 2 - minLeft * unit;

        // Kategoriebeschriftung
        var cl;
        if (!horizontal) {
          cl = el("text", { x: bandStart + band / 2, y: plot.y + plot.h + fs + 4, "text-anchor": "middle", "font-size": fs, fill: "#32363a" }, gAxis);
          cl.textContent = truncate(c.label, Math.max(band - 4, 20), fs);
        } else {
          cl = el("text", { x: plot.x - 8 - (showLabels && vmin < 0 ? maxValLabelW + 6 : 0), y: bandStart + band / 2 + fs * 0.35, "text-anchor": "end", "font-size": fs, fill: "#32363a" }, gAxis);
          cl.textContent = truncate(c.label, W * 0.3, fs);
        }
        el("title", {}, cl).textContent = c.label;

        measures.forEach(function (m, mi) {
          var v = c.values[m.key];
          if (v === undefined) return;
          var cStart = origin + pos[mi].l * unit;
          var cSize = pos[mi].w * unit;
          var vp = vPos(v);
          var r;
          if (!horizontal) {
            r = el("rect", { x: cStart, y: Math.min(vp, zero), width: Math.max(0.5, cSize), height: Math.max(v === 0 ? 0 : 1, Math.abs(zero - vp)), fill: m.color, class: "bar" }, gBars);
          } else {
            r = el("rect", { x: Math.min(vp, zero), y: cStart, width: Math.max(v === 0 ? 0 : 1, Math.abs(zero - vp)), height: Math.max(0.5, cSize), fill: m.color, class: "bar" }, gBars);
          }
          var info = { category: c.label, measure: m.label, value: v, color: m.color, text: fmtVal(v) };
          r.addEventListener("mousemove", function (ev) { self._showTip(ev, info); });
          r.addEventListener("mouseleave", function () { self._tip.style.display = "none"; });
          r.addEventListener("click", function () {
            self._selection = { category: info.category, measure: info.measure, value: info.value };
            self.dispatchEvent(new Event("onSelect"));
          });

          // Überlagerte Balken nur beschriften, wenn der Text in den Balken passt
          var fits = !m.overlay || (horizontal
            ? cSize >= fs + 2 && Math.abs(zero - vp) > textWidth(info.text, fs - 1) + 8
            : cSize >= textWidth(info.text, fs - 1) + 4 && Math.abs(zero - vp) > fs + 6);
          if (showLabels && m.showLabel && fits) {
            // Überlagerte Balken innen am Balkenende beschriften, sonst außen
            var inside = m.overlay ? -1 : 1;
            var t;
            if (!horizontal) {
              var ty = v >= 0 ? (inside > 0 ? vp - 4 : vp + fs) : (inside > 0 ? vp + fs : vp - 4);
              t = el("text", { x: cStart + cSize / 2, y: ty, "text-anchor": "middle", "font-size": fs - 1 }, gLabels);
            } else {
              var tx2 = vp + (v >= 0 ? 4 : -4) * inside;
              t = el("text", { x: tx2, y: cStart + cSize / 2 + (fs - 1) * 0.35, "text-anchor": (v >= 0) === (inside > 0) ? "start" : "end", "font-size": fs - 1 }, gLabels);
            }
            t.setAttribute("fill", "#32363a");
            t.setAttribute("stroke", "#ffffff");
            t.setAttribute("stroke-width", "3");
            t.setAttribute("paint-order", "stroke");
            t.setAttribute("pointer-events", "none");
            t.textContent = info.text;
          }
        });
      });
    }

    _showTip(ev, info) {
      var rect = this.getBoundingClientRect();
      var tip = this._tip;
      tip.innerHTML = "";
      var b = document.createElement("b"); b.textContent = info.category; tip.appendChild(b);
      var i = document.createElement("i"); i.style.background = info.color; tip.appendChild(i);
      tip.appendChild(document.createTextNode(info.measure + ": " + info.text));
      tip.style.display = "block";
      var x = ev.clientX - rect.left + 12, y = ev.clientY - rect.top + 12;
      if (x + tip.offsetWidth > rect.width) x = ev.clientX - rect.left - tip.offsetWidth - 12;
      if (y + tip.offsetHeight > rect.height) y = ev.clientY - rect.top - tip.offsetHeight - 12;
      tip.style.left = Math.max(0, x) + "px";
      tip.style.top = Math.max(0, y) + "px";
    }
  }

  if (!customElements.get("com-custom-barspacing-chart")) {
    customElements.define("com-custom-barspacing-chart", BarSpacingChart);
  }
})();
