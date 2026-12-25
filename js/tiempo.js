// Relojes pausables. Todos los temporizadores del juego pasan por aquí,
// para que la pausa los detenga y los reanude a la vez sin perder el tiempo
// que les quedaba.
(function () {
  'use strict';

  // Solo en pruebas automáticas: acelera relojes y audio por igual.
  const VEL = (window.TS_PRUEBA && window.TS_PRUEBA.velocidad) || 1;

  const vivos = new Set();
  let enPausa = false;

  function despues(ms, fn) {
    const t = { restante: Math.max(0, ms / VEL), id: 0, inicio: 0, vivo: true };
    t.arrancar = function () {
      t.inicio = performance.now();
      t.id = setTimeout(function () {
        if (!t.vivo) return;
        t.vivo = false;
        vivos.delete(t);
        fn();
      }, t.restante);
    };
    t.detener = function () {
      clearTimeout(t.id);
      t.restante = Math.max(0, t.restante - (performance.now() - t.inicio));
    };
    t.cancelar = function () {
      if (!t.vivo) return;
      t.vivo = false;
      clearTimeout(t.id);
      vivos.delete(t);
    };
    vivos.add(t);
    if (!enPausa) t.arrancar();
    return t;
  }

  function pausar() {
    if (enPausa) return;
    enPausa = true;
    vivos.forEach(function (t) { t.detener(); });
  }

  function reanudar() {
    if (!enPausa) return;
    enPausa = false;
    vivos.forEach(function (t) { t.arrancar(); });
  }

  window.TSTiempo = {
    despues: despues,
    pausar: pausar,
    reanudar: reanudar,
    enPausa: function () { return enPausa; },
    VEL: VEL,
  };
})();
