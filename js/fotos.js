// ¿Te suena? — las fotos del tema «Fotos».
//
// Carga las fotos y las pinta en un lienzo, enteras y centradas, más o menos nítidas: en la
// partida la foto empieza borrosa y se va aclarando.
//
//   img/f/<archivo>.webp   una foto por archivo
//   img/k/<n>.bin          (solo en la versión agrupada) varias fotos seguidas; cada pregunta
//                          lleva «fk»: [número de paquete, primer byte, longitud]
(function () {
  'use strict';

  const ESPERA_MS = 12000;   // una foto que tarda más que esto se da por perdida
  const GUARDADAS = 6;       // fotos que se tienen a mano (la de ahora y las siguientes)
  const COLUMNAS = 5;        // lo más borrosa: la foto reducida a este ancho
  const CURVA = 1.45;        // cuánto se resiste al principio a aclararse
  const LADO_MAX = 1400;     // tope del lienzo, en píxeles reales

  const cargas = new Map();    // archivo -> promesa de la foto
  const listas = new Map();    // archivo -> { fuente, ancho, alto, pasos } (en orden de uso)
  const paquetes = new Map();  // número -> promesa de los bytes del paquete
  const borrador = document.createElement('canvas');

  function deUrl(url) {
    return new Promise(function (bien, mal) {
      const im = new Image();
      im.decoding = 'async';
      im.onload = function () { bien(im); };
      im.onerror = function () { mal(new Error('foto')); };
      im.src = url;
    });
  }

  function dePaquete(k) {
    let p = paquetes.get(k[0]);
    if (!p) {
      p = fetch('img/k/' + k[0] + '.bin').then(function (r) {
        if (!r.ok) throw new Error('paquete');
        return r.arrayBuffer();
      });
      paquetes.set(k[0], p);
      p.catch(function () { paquetes.delete(k[0]); });
    }
    return p.then(function (bytes) {
      const trozo = new Blob([bytes.slice(k[1], k[1] + k[2])], { type: 'image/webp' });
      // Sin dirección de por medio cuando se puede: vale también donde no dejan abrir «blob:».
      if (window.createImageBitmap) return window.createImageBitmap(trozo);
      const url = URL.createObjectURL(trozo);
      const soltar = function () { URL.revokeObjectURL(url); };
      const carga = deUrl(url);
      carga.then(soltar, soltar);
      return carga;
    });
  }

  // La foto a mitades sucesivas: así, al pintarla muy pequeña, cada punto es el promedio de su
  // trozo y no un píxel suelto (que haría bailar los colores al aclararse).
  function reducir(fuente, ancho, alto) {
    const pasos = [];
    let de = fuente, w = ancho, h = alto;
    while (w > COLUMNAS * 2 && h > 2) {
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(w / 2));
      c.height = Math.max(1, Math.round(h / 2));
      const x = c.getContext('2d');
      x.imageSmoothingEnabled = true;
      x.drawImage(de, 0, 0, w, h, 0, 0, c.width, c.height);
      pasos.push(c);
      de = c; w = c.width; h = c.height;
    }
    return pasos;
  }

  function guardar(archivo, fuente) {
    const ancho = fuente.naturalWidth || fuente.width, alto = fuente.naturalHeight || fuente.height;
    if (!(ancho > 0 && alto > 0)) throw new Error('foto vacía');
    listas.set(archivo, { fuente: fuente, ancho: ancho, alto: alto, pasos: reducir(fuente, ancho, alto) });
    while (listas.size > GUARDADAS) {
      const viejo = listas.keys().next().value;
      const f = listas.get(viejo).fuente;
      if (f.close) f.close();
      listas.delete(viejo);
      cargas.delete(viejo);
    }
    return listas.get(archivo);
  }

  // Deja la foto de la pregunta lista para pintarla. La promesa falla si no se puede cargar.
  function cargar(q) {
    if (!q || !q.f) return Promise.reject(new Error('sin foto'));
    if (listas.has(q.f)) {
      // (la recién usada pasa al final: es la última que se soltará)
      const x = listas.get(q.f);
      listas.delete(q.f);
      listas.set(q.f, x);
      return Promise.resolve(x);
    }
    let p = cargas.get(q.f);
    if (p) return p;
    const origen = q.fk ? dePaquete(q.fk) : deUrl('img/f/' + q.f + '.webp');
    p = new Promise(function (bien, mal) {
      const tope = setTimeout(function () { mal(new Error('tarda')); }, ESPERA_MS);
      origen.then(function (fuente) { clearTimeout(tope); bien(guardar(q.f, fuente)); })
        .catch(function (e) { clearTimeout(tope); mal(e); });
    });
    cargas.set(q.f, p);
    p.catch(function () { if (cargas.get(q.f) === p) cargas.delete(q.f); });
    return p;
  }

  function lista(q) { return !!q && !!q.f && listas.has(q.f); }

  function borrar(lienzo) {
    const x = lienzo.getContext('2d');
    x.clearRect(0, 0, lienzo.width, lienzo.height);
    delete lienzo.dataset.foto;
    delete lienzo.dataset.nitidez;
  }

  function esquinas(x, a, b, w, h, r) {
    x.beginPath();
    x.moveTo(a + r, b);
    x.arcTo(a + w, b, a + w, b + h, r);
    x.arcTo(a + w, b + h, a, b + h, r);
    x.arcTo(a, b + h, a, b, r);
    x.arcTo(a, b, a + w, b, r);
    x.closePath();
  }

  // Pinta la foto de la pregunta en el lienzo con la nitidez pedida: de 0 (irreconocible) a 1
  // (tal cual). Devuelve si la ha pintado: no, si la foto aún no está cargada.
  function pintar(lienzo, q, nitidez) {
    const caja = lienzo.getBoundingClientRect();
    const escala = Math.min(window.devicePixelRatio || 1, 3);
    let W = Math.round(caja.width * escala), H = Math.round(caja.height * escala);
    if (Math.max(W, H) > LADO_MAX) { const k = LADO_MAX / Math.max(W, H); W = Math.round(W * k); H = Math.round(H * k); }
    if (W < 2 || H < 2) return false;
    if (lienzo.width !== W || lienzo.height !== H) { lienzo.width = W; lienzo.height = H; }
    const foto = lista(q) ? listas.get(q.f) : null;
    if (!foto) { borrar(lienzo); return false; }

    const x = lienzo.getContext('2d');
    const e = Math.min(W / foto.ancho, H / foto.alto);
    const w = Math.max(1, Math.round(foto.ancho * e)), h = Math.max(1, Math.round(foto.alto * e));
    const a = Math.round((W - w) / 2), b = Math.round((H - h) / 2);
    const n = Math.max(0, Math.min(1, Number(nitidez) || 0));
    x.clearRect(0, 0, W, H);
    x.save();
    esquinas(x, a, b, w, h, Math.min(w, h, 14 * escala) / 2);
    x.clip();
    x.imageSmoothingEnabled = true;
    x.imageSmoothingQuality = 'high';
    const columnas = Math.round(COLUMNAS * Math.pow(w / COLUMNAS, Math.pow(n, CURVA)));
    if (n >= 1 || columnas >= w) {
      x.drawImage(foto.fuente, 0, 0, foto.ancho, foto.alto, a, b, w, h);
    } else {
      // Borrosa: se reduce a unas pocas columnas y se estira otra vez, suavizando.
      const filas = Math.max(2, Math.round(columnas * h / w));
      let de = foto.fuente, dw = foto.ancho, dh = foto.alto;
      for (let i = 0; i < foto.pasos.length && foto.pasos[i].width >= columnas; i++) { de = foto.pasos[i]; dw = de.width; dh = de.height; }
      if (borrador.width !== columnas || borrador.height !== filas) { borrador.width = columnas; borrador.height = filas; }
      const y = borrador.getContext('2d');
      y.imageSmoothingEnabled = true;
      y.clearRect(0, 0, columnas, filas);
      y.drawImage(de, 0, 0, dw, dh, 0, 0, columnas, filas);
      // (se estira desde medio punto hacia dentro para que los bordes no se aclaren)
      x.drawImage(borrador, 0.5, 0.5, columnas - 1, filas - 1, a, b, w, h);
    }
    x.restore();
    lienzo.dataset.foto = q.f;
    lienzo.dataset.nitidez = n.toFixed(2);
    return true;
  }

  // De quién es la foto y con qué licencia: lo que se enseña con la respuesta.
  function credito(q) {
    if (!q || !q.fc) return null;
    // (de un cuadro o de una escultura se nombra al artista, no a quien hizo la foto)
    return { texto: (q.ft === 'obra' || q.ft === 'cuadro' ? 'Imagen: ' : 'Foto: ') + q.fc[0] + ' · ' + q.fc[1], enlace: q.fc[2] };
  }

  window.TSFotos = {
    cargar: cargar,
    lista: lista,
    pintar: pintar,
    borrar: borrar,
    credito: credito,
    estado: function () { return { listas: Array.from(listas.keys()), cargando: Array.from(cargas.keys()).filter(function (k) { return !listas.has(k); }) }; },
  };
})();
