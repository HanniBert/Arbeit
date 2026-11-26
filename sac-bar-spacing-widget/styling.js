/*
 * Styling-Panel für das Balkendiagramm mit variablen Abständen.
 * Erscheint in SAC im Designer unter "Styling", wenn das Widget markiert ist.
 */
(function () {
  "use strict";

  var DEFAULT_COLORS = ["#1F4E79", "#7F8C9A", "#C3CCD6", "#C55A11", "#F4B183", "#548235", "#A9D18E", "#7030A0"];

  var tpl = document.createElement("template");
  tpl.innerHTML =
    "<style>" +
    ":host{display:block;font-family:'72',Arial,Helvetica,sans-serif;font-size:12px;color:#32363a;}" +
    "fieldset{border:1px solid #d9d9d9;border-radius:4px;margin:0 0 12px;padding:8px;}" +
    "legend{font-weight:bold;padding:0 4px;}" +
    "label{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:4px 0;}" +
    "input[type=number],input[type=text],select{width:110px;box-sizing:border-box;padding:3px 4px;border:1px solid #bfbfbf;border-radius:3px;font:inherit;}" +
    ".m{border:1px solid #e5e5e5;border-radius:4px;padding:6px;margin:6px 0;background:#fafafa;}" +
    ".m h4{margin:0 0 4px;display:flex;justify-content:space-between;align-items:center;font-size:12px;}" +
    ".m h4 button{border:none;background:none;color:#bb0000;cursor:pointer;font-size:14px;}" +
    ".hint{color:#6a6d70;font-size:11px;margin:4px 0 0;}" +
    "button.add{width:100%;padding:5px;border:1px dashed #0a6ed1;color:#0a6ed1;background:#fff;border-radius:4px;cursor:pointer;}" +
    "</style>" +
    "<fieldset><legend>Allgemein</legend>" +
    "<label>Titel <input type='text' data-p='title'></label>" +
    "<label>Ausrichtung <select data-p='orientation'><option value='vertical'>Säulen (vertikal)</option><option value='horizontal'>Balken (horizontal)</option></select></label>" +
    "<label>Kategorie-Abstand % <input type='number' data-p='categoryGap' data-t='n' min='0' max='95'></label>" +
    "<label>Standard-Balkenabstand % <input type='number' data-p='defaultGap' data-t='n'></label>" +
    "<label>Max. Balkenbreite px <input type='number' data-p='maxBarWidth' data-t='n' min='0'></label>" +
    "<label>Datenbeschriftung <input type='checkbox' data-p='showDataLabels' data-t='b'></label>" +
    "<label>Legende <input type='checkbox' data-p='showLegend' data-t='b'></label>" +
    "<label>Legendenposition <select data-p='legendPosition'><option value='bottom'>unten</option><option value='top'>oben</option></select></label>" +
    "<label>Gitternetz <input type='checkbox' data-p='showGrid' data-t='b'></label>" +
    "<label>Skalierung <select data-p='scale'><option value='auto'>automatisch</option><option value='none'>keine</option><option value='thousand'>Tsd.</option><option value='million'>Mio.</option><option value='billion'>Mrd.</option></select></label>" +
    "<label>Dezimalstellen <input type='number' data-p='decimals' data-t='i' min='0' max='6'></label>" +
    "<label>Schriftgröße <input type='number' data-p='fontSize' data-t='i' min='8' max='24'></label>" +
    "</fieldset>" +
    "<fieldset><legend>Kennzahlen (Reihenfolge wie im Builder)</legend>" +
    "<div class='list'></div>" +
    "<button class='add' type='button'>+ Kennzahl-Einstellung hinzufügen</button>" +
    "<p class='hint'>Abstand: in % der Balkenbreite zum vorherigen Balken, negativ = Überlappung.<br>Überlagern: Balken wird zentriert über den vorherigen gelegt (z. B. Netto in Brutto, dazu Breite &lt; 100 % wählen).</p>" +
    "</fieldset>";

  class BarSpacingStyling extends HTMLElement {
    constructor() {
      super();
      this._shadow = this.attachShadow({ mode: "open" });
      this._shadow.appendChild(tpl.content.cloneNode(true));
      this._props = {};
      this._list = this._shadow.querySelector(".list");

      this._shadow.querySelectorAll("[data-p]").forEach((inp) => {
        inp.addEventListener("change", () => {
          var t = inp.dataset.t, v;
          if (t === "b") v = inp.checked;
          else if (t === "n") v = Number(inp.value);
          else if (t === "i") v = parseInt(inp.value, 10);
          else v = inp.value;
          if ((t === "n" || t === "i") && !isFinite(v)) return;
          this._fire({ [inp.dataset.p]: v });
        });
      });

      this._shadow.querySelector(".add").addEventListener("click", () => {
        var arr = this._settings();
        arr.push({});
        this._saveSettings(arr);
      });
    }

    onCustomWidgetBeforeUpdate(changedProperties) {
      this._props = Object.assign({}, this._props, changedProperties);
    }

    onCustomWidgetAfterUpdate() {
      var p = this._props;
      this._shadow.querySelectorAll("[data-p]").forEach(function (inp) {
        var v = p[inp.dataset.p];
        if (v === undefined) return;
        if (inp.dataset.t === "b") inp.checked = !!v;
        else inp.value = v;
      });
      this._renderList();
    }

    _settings() {
      try {
        var a = JSON.parse(this._props.measureSettings || "[]");
        return Array.isArray(a) ? a : [];
      } catch (e) { return []; }
    }

    _saveSettings(arr) {
      this._fire({ measureSettings: JSON.stringify(arr) });
    }

    _fire(props) {
      this._props = Object.assign({}, this._props, props);
      this.dispatchEvent(new CustomEvent("propertiesChanged", { detail: { properties: props } }));
      if (props.measureSettings !== undefined) this._renderList();
    }

    _renderList() {
      var arr = this._settings();
      if (!arr.length) arr = [{}];
      var defGap = this._props.defaultGap !== undefined ? this._props.defaultGap : 10;
      var list = this._list;
      list.innerHTML = "";
      var self = this;

      arr.forEach(function (s, i) {
        var box = document.createElement("div");
        box.className = "m";
        box.innerHTML =
          "<h4><span>Kennzahl " + (i + 1) + "</span><button type='button' title='Entfernen'>✕</button></h4>" +
          "<label>Legendentext <input type='text' data-k='label' placeholder='aus Datenquelle'></label>" +
          "<label>Farbe <input type='color' data-k='color'></label>" +
          "<label>Breite % <input type='number' data-k='width' min='1' step='5'></label>" +
          (i > 0
            ? "<label>Abstand davor % <input type='number' data-k='gap' step='5'></label>" +
              "<label>Überlagern <input type='checkbox' data-k='overlay'></label>"
            : "") +
          "<label>Beschriftung <input type='checkbox' data-k='showLabel'></label>";

        box.querySelector("[data-k=label]").value = s.label || "";
        box.querySelector("[data-k=color]").value = s.color || DEFAULT_COLORS[i % DEFAULT_COLORS.length];
        box.querySelector("[data-k=width]").value = s.width !== undefined ? s.width : 100;
        if (i > 0) {
          box.querySelector("[data-k=gap]").value = s.gap !== undefined ? s.gap : defGap;
          box.querySelector("[data-k=overlay]").checked = !!s.overlay;
          box.querySelector("[data-k=gap]").disabled = !!s.overlay;
        }
        box.querySelector("[data-k=showLabel]").checked = s.showLabel !== false;

        box.querySelectorAll("[data-k]").forEach(function (inp) {
          inp.addEventListener("change", function () {
            var all = self._settings();
            while (all.length <= i) all.push({});
            var k = inp.dataset.k, v;
            if (inp.type === "checkbox") v = inp.checked;
            else if (inp.type === "number") { v = Number(inp.value); if (!isFinite(v)) return; }
            else v = inp.value;
            if (k === "label" && v === "") delete all[i].label;
            else all[i][k] = v;
            self._saveSettings(all);
          });
        });

        box.querySelector("h4 button").addEventListener("click", function () {
          var all = self._settings();
          all.splice(i, 1);
          self._saveSettings(all);
        });

        list.appendChild(box);
      });
    }
  }

  if (!customElements.get("com-custom-barspacing-styling")) {
    customElements.define("com-custom-barspacing-styling", BarSpacingStyling);
  }
})();
