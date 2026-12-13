import React, { useEffect, useLayoutEffect, useState} from "react";
 
import rough from "roughjs/bundled/rough.esm"; //menggambar line dan rectangle dengan sketsa tangan 

import { getStroke } from 'perfect-freehand'; //menggambar pencil bebas dengan goresan halus

// import './App.css';

const generator = rough.generator();

// fungsi untuk membuat elemen garis atau persegi panjang
function createElement(id, x1, y1, x2, y2, type) {
  switch (type) {
    case "line":
    case "rectangle":
      const roughElement = 
        type === "line" 
          ? generator.line(x1, y1, x2, y2) // membuat garis dengan koordinat titik awal dan akhir 
          : generator.rectangle(x1, y1, x2 - x1, y2 - y1); // membuat perrsegi panjang dengan menghitung lebar dan tinggi rectangle
        return {id, x1, y1, x2, y2, type, roughElement};
    case "pencil":
      return {id, type, points: [{x: x1, y: y1}]}; // menggambar pencil atau goresan bebas
    
    default:
      throw new Error(`Type not recognised: ${type}`) // informasi terjadi kesalahan atau eror

  }
}

// mengecek interaksi mouse , x , y posisi mouse saat ini , x1, y1 titik koordinat
const nearPoint = (x, y, x1, y1, name) => {
  return Math.abs( x - x1 ) < 5 && Math.abs(y - y1) < 5? name : null; //ketika mouse berada dalam jarak 5 piksel dari titik x1, y1 maka return null
};

// Fungsi untuk mengecek apakah mouse, (x, y) berada di atas garis yang dibentuk oleh (x1, y1) dan (x2, y2)
const online = (x1, y1, x2, y2, x, y, maxDistance = 1) => {
  const a = { x: x1, y: y1 }; // Titik A dari garis
  const b = { x: x2, y: y2 }; // Titik B dari garis
  const c = { x, y }; // Titik yang ingin diperiksa
  // Menghitung selisih antara panjang garis AB dan jumlah panjang garis AC + BC. Jika titik C berada pada garis AB, selisihnya akan mendekati null
  const offset = distance(a, b) - (distance(a, c) + distance(b, c));
  return Math.abs(offset) < maxDistance ? "inside" : null; 
  // Mengembalikan "inside" jika selisih absolut kurang dari maxDistance, jika tidak null
}
// Fungsi untuk menentukan posisi titik (x, y) relatif terhadap elemen
const positionWithinElement = (x, y, element) => {
  const{type, x1, x2, y1, y2} = element; // Mendapatkan tipe dan koordinat elemen
  switch (type) {
    case "line":
      const on = online (x1, y1, x2, y2, x, y); // Mengecek apakah titik berada di atas garis
      const start = nearPoint(x, y, x1, y1, "start"); // Mengecek apakah titik dekat dengan titik awal garis
      const end = nearPoint(x, y, x2, y2, "end"); // Mengecek apakah titik dekat dengan titik akhir garis
      // Mengembalikan "start", "end", atau "on" jika salah satu kondisi terpenuhi, jika tidak null
      return start || end || on;
    case "rectangle":
      const topLeft = nearPoint(x, y, x1, y1, "tl"); // Mengecek titik kiri atas
      const topRight = nearPoint(x, y, x2, y1, "tr"); // Mengecek titik kanan atas
      const bottomLeft = nearPoint(x, y, x1, y2, "bl"); // Mengecek titik kiri bawah
      const bottomRight = nearPoint(x, y, x2, y2, "br"); // Mengecek titik kanan bawah
      const inside = x >= x1 && x <= x2 && y >= y1 && y <= y2 ? "inside" : null; // Mengecek apakah titik berada di dalam persegi panjang
      // Mengembalikan posisi yang sesuai atau "inside" di dalam, jika tidak null
      return topLeft || topRight || bottomLeft || bottomRight || inside;
    case "pencil":
      // Mengecek apakah titik berada di antara segmen-segmen garis pensil
      const betweenAnyPoint = element.points.some((point, index) =>{
      const nextPoint = element.points[index + 1]; // Mendapatkan titik berikutnya
      if(!nextPoint) return false; // Jika tidak ada titik berikutnya, kembali false
      // Mengecek apakah titik berada di atas segmen garis dengan toleransi 5 piksel
      return online(point.x, point.y, nextPoint.x, nextPoint.y, x, y, 5) != null;
      });
      // Mengembalikan "inside" jika berada di antara segmen, jika tidak null
      return betweenAnyPoint ? "inside" : null;
      
    default:
      throw new Error(`Type not recognised: ${type}`)  
  }
};
// Fungsi untuk menghitung jarak antara dua titik (a dan b)  
const distance = (a, b) => Math.sqrt(
  Math.pow(a.x - b.x, 2) + Math.pow(a.y - b.y, 2) // Menggunakan rumus jarak Euclidean
);

// Fungsi untuk mendapatkan elemen pada posisi (x, y)
const getElementAtPosition = (x, y, elements) => {
  return elements
  // Memetakan setiap elemen dan menambahkan properti 'position' (hasil dari positionWithinElement)
  .map(element => ({ ...element, position : positionWithinElement(x, y, element) }))
  // Mengembalikan elemen pertama yang memiliki posisi tidak null (yaitu, mouse berada di atasnya)
  .find(element => element.position !== null); 
};
// Fungsi untuk menyesuaikan koordinat elemen agar x1 <= x2 dan y1 <= y2 (untuk persegi panjang) atau x1 < x2 (untuk garis)
const adjustElementCordinates = element => {
  const {type, x1, y1, x2, y2} = element; // Mendapatkan tipe dan koordinat elemen
  if(type === "rectangle") {
    const minX = Math.min(x1, x2); // Menentukan nilai x minimum
    const maxX = Math.max(x1, x2); // Menentukan nilai x maksimum
    const minY = Math.min(y1, y2); // Menentukan nilai y minimum
    const maxY = Math.max(y1, y2); // Menentukan nilai y maksimum
    // Mengembalikan koordinat yang disesuaikan
    return {x1: minX, y1: minY, x2: maxX, y2: maxY};
  } else {
    // Logika jika garis ditarik dari kiri ke kanan
    if(x1 < x2 || (x1 === x2 && y1 < y2)) {
      return {x1, y1, x2, y2};  //logika jika vertikal
    } else{
      // Mengembalikan koordinat yang dibalik (untuk memastikan x1 <= x2 dan y1 <= y2 jika ditarik sebaliknya)
      return {x1: x2, y1: y2, x2: x1, y2: y1};
    }
  }
};
// Fungsi untuk menentukan jenis kursor mouse berdasarkan posisi interaksi
const cursorForPosition = position => {
  switch (position) {
  case "tl": //kiri atas
  case "br": //kanan bawah
  case "start":  //mulai
  case "end":    // selesai
    return "nwse-resize"; // Kursor resize diagonal (North-West, South-East)
  case "tr": //kanan atas
  case "bl": //kiri bawah
    return "nesw-resize";
  default:
    return "move";// Kursor pindah
  }
};
// Fungsi untuk menghitung ulang koordinat saat elemen diubah ukurannya 
const resizedCoordinates = (clientX, clientY, position, coordinates) => {
  const {x1, y1, x2, y2} = coordinates; // Mendapatkan koordinat asli elemen
  switch (position) {
    case "tl": //kiri atas (mengubah x1, y1)
    case "start": //mulai  (mengubah x1, y1)
      return {x1: clientX, y1: clientY, x2, y2}; // Mengembalikan koordinat baru
    case "tr": //kanan atas (mengubah x2, y1)
      return {x1, y1: clientY, x2: clientX, y2}; // Mengembalikan koordinat baru
    case "bl": // Kiri bawah (mengubah x1, y2) 
      return {x1: clientX, y1, x2, y2: clientY}; // Mengembalikan koordinat baru
    case "br": // Kanan bawah (mengubah x2, y2)
    case "end": // Titik akhir garis (mengubah x2, y2)
      return {x1, y1, x2: clientX, y2: clientY}; // Mengembalikan koordinat baru
    default:
      return null;
  }
};


// ===================================================================================
// STRUKTUR DATA & LOGIKA UNDO/REDO (DOUBLY LINKED LIST)
// ===================================================================================

const useHistory = initialState => {
  
  // struktur: { state, prev, next }
  const [currentNode, setCurrentNode] = useState({ state: initialState, prev: null, next: null });
  // Fungsi untuk mengatur ulang seluruh riwayat ke state baru
  const resetState = newState => { 
    // Membuat node baru tanpa prev/next
    const newNode = { state: newState, prev: null, next: null };
     // Mengatur node saat ini ke node baru (mengosongkan riwayat)
    setCurrentNode(newNode);
  };

  // Fungsi untuk mengatur state baru, dengan opsi untuk menimpa state saat ini
  const setState = (action, overwrite = false) => {
    // Menentukan newState: jika 'action' adalah fungsi, panggil dengan state saat ini; jika tidak, gunakan 'action' langsung
    const newState = typeof action === "function" ? action(currentNode.state) : action;

    if (overwrite) {
      // Jika overwrite, state pada node saat ini diperbarui
      const nodeCopy = { ...currentNode, state: newState };
      // Hubungkan node sebelumnya (jika true) dengan node yang baru
      if (nodeCopy.prev) {
        // Sambungkan next dari node sebelumnya ke nodeCopy yang baru
        nodeCopy.prev.next = nodeCopy;
      }
      // Mengatur node saat ini ke nodeCopy yang diperbarui
      setCurrentNode(nodeCopy);
    } else {
      // Buat node baru untuk state baru
      const newNode = { state: newState, prev: currentNode, next: null };
      // Hubungkan node lama ke node baru
      currentNode.next = newNode;
      // Pindahkan pointer ke node baru
      setCurrentNode(newNode);
    }
  };

  const undo = () => {
    // Pindah ke node sebelumnya jika ada
    if (currentNode.prev) {
      setCurrentNode(currentNode.prev);
    }
  };
  // Fungsi untuk membatalkan aksi (kembali ke state sebelumnya)
  const redo = () => {
    // Pindah ke node berikutnya jika ada
    if (currentNode.next) {
     // Mengatur node saat ini ke node sebelumnya
      setCurrentNode(currentNode.next);
    }
  };

  // keluaran (output) dari useHistory
  return [currentNode.state, setState, undo, redo, resetState];
};

// ===================================================================================
// ===================================================================================

// Fungsi untuk mengkonversi stroke (dari perfect-freehand) menjadi path SVG
const getSvgPathFromStroke = stroke =>{
  // Jika stroke kosong, kembalikan string kosong
  if (!stroke.length) return ""

  // Menggunakan reduce untuk membangun string path SVG
  const d = stroke.reduce(
    (acc, [x0, y0], i, arr) => {
      // Mendapatkan titik berikutnya (melakukan wrap-around untuk membentuk kurva tertutup)
      const [x1, y1] = arr[(i + 1) % arr.length]
      // Menambahkan koordinat ke array akumulator untuk perintah 'Q' (kurva kuadratik)
      acc.push(x0, y0, (x0 + x1) / 2, (y0 + y1) / 2)
      return acc
    },
    // Memulai path dengan "M" (MoveTo) ke titik pertama, diikuti "Q" (Quadratic Bezier Curve)
    ["M", ...stroke[0], "Q"]
  )
  // Menambahkan "Z" untuk menutup path
  d.push("Z")
  // Menggabungkan array menjadi string path SVG
  return d.join(" ");
}


// Fungsi untuk menggambar elemen di canvas
const drawElement = (roughCanvas, context, element) => {
  switch (element.type) {
    case "line":
    case "rectangle":
      // Menggambar elemen kasar menggunakan roughjs
      roughCanvas.draw(element.roughElement) 
      break;
    case "pencil":
    //untuk mengatur karakteristik goresan
    // Mendapatkan stroke dari perfect-freehand berdasarkan titik-titik elemen pensil, lalu mengkonversinya menjadi path SVG
    const stroke = getSvgPathFromStroke(getStroke(element.points));
    // Mengisi path yang dihasilkan di konteks 2D canvas
      context.fill(new Path2D(stroke));
      break;
    default:
      throw new Error (`Type not recognised: ${element.type}`)
  } 
}; 
// Fungsi pembantu untuk menentukan apakah elemen memerlukan penyesuaian koordinat setelah digambar/resize
const adjustmentRequaired = type => ['line', 'rectangle'].includes(type);
  

// Komponen utama aplikasi React
const App = () => {
  const [canvasSize, setCanvasSize] = useState(() => ({
    width: document.documentElement.clientWidth,
    height: document.documentElement.clientHeight,
  }));
  // Menggunakan custom hook useHistory untuk mengelola state elemen dan fungsionalitas undo/redo
  const [elements, setElements, undo, redo, resetElements] = useHistory([]); //pengecekan elemen
  const [action, setAction] = useState("none"); //mengecek pergerakan mouse pada canvas
  const [tool, setTool] = useState("pencil"); //mengecek pergerakan pensil pada canvas
  const [selectedElement, setSelectedElement] = useState(null);
   // Membuat ref untuk elemen input file (digunakan untuk memicu klik secara programatis)
  const inputFile = React.useRef(null); 
  const canvasRef = React.useRef(null);
  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    const updateSize = () => {
      const bounds = canvas.getBoundingClientRect();
      const nextSize = {
        width: Math.round(bounds.width),
        height: Math.round(bounds.height),
      };
      setCanvasSize(current =>
        current.width === nextSize.width && current.height === nextSize.height
          ? current
          : nextSize
      );
    };

    updateSize();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", updateSize);
      return () => window.removeEventListener("resize", updateSize);
    }

    const observer = new ResizeObserver(updateSize);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, []);

  // Ini memastikan canvas diperbarui tepat waktu dan mencegah flickering
  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas.getContext("2d"); // Mendapatkan konteks 2D dari canvas
    context.clearRect(0, 0, canvas.width, canvas.height); //Membersihkan seluruh area canvas

    // Membuat instance rough.canvas untuk menggambar elemen kasar
    const roughCanvas = rough.canvas(canvas);
    //Menggambar setiap elemen dalam array 'elements' ke canvas
    elements.forEach(element => drawElement(roughCanvas, context, element));
  }, [elements, canvasSize]);  // Menjalankan ulang saat gambar atau ukuran viewport berubah

  // useEffect untuk menangani event keyboard (Ctrl+Z/Cmd+Z untuk undo
  useEffect(() => {
    const UndoRedoFunction = event => { // Fungsi handler untuk event keydown
      if ((event.metaKey || event.ctrlKey) && event.key === "z") { // Jika Ctrl/Cmd + Z ditekan
        if (event.shiftKey) {
          redo(); // Panggil fungsi redo
        } else {
          undo(); // Panggil fungsi undo
        }
      }
    };
    
    // Menambahkan event listener untuk keydown ke seluruh dokumen
    document.addEventListener("keydown", UndoRedoFunction);
    return () => {
      // Menghapus event listene
      document.removeEventListener("keydown", UndoRedoFunction);
    }
    //akan dijalankan ulang hanya jika fungsi undo atau redo berubah (biasanya tidak berubah
  }, [undo, redo]);
   
  // Fungsi untuk memperbarui elemen yang ada di array 'elements'
  const updatedElement = (id, x1, y1, x2, y2, type) => {
    // Membuat salinan array elemen untuk menghindari mutasi langsung state
    const elementsCopy = [...elements];
    
    
    switch (type) {
      case "line":
      case "rectangle":
        // Membuat ulang elemen kasar dengan koordinat baru dan menimpanya di salinan array
        elementsCopy[id] = createElement(id, x1, y1, x2, y2, type);
        break;
      case "pencil":
        // Menambahkan titik baru ke array 'points' dari elemen pensil yang sedang digambar
        elementsCopy[id].points = [...elementsCopy[id].points, {x: x2, y: y2}];
        break;
        default:
          throw new Error(`Type not recognised: ${type}`)
    }
    // Memperbarui state 'elements' dengan salinan yang dimodifikasi. Argumen 'true' menandakan untuk menimpa state saat ini dalam riwayat undo/redo
    setElements(elementsCopy, true);
  };


 

  // fungsi untun menghandle mouse down (saat mouse ditekan)
  const handleMouseDown = event => {
    //Mendapatkan koordinat X dan Y posisi mouse
    const { clientX, clientY } = event; 
    
    if(tool === "selection"){
      const element = getElementAtPosition(clientX, clientY, elements);
      if(element){
        if(element.type === "pencil") {
          // Menghitung offset X dan Y untuk setiap titik di elemen pensil relatif terhadap posisi mouse
          const xOffset = element.points.map(point => clientX - point.x);
          const yOffset = element.points.map(point => clientY - point.y);
          // Menyimpan elemen yang dipilih dengan offset
          setSelectedElement({...element, xOffset, yOffset });
        } else { 
          // Jika elemen adalah garis atau persegi panjang
          const offsetX = clientX - element.x1; // Menghitung offset X dari titik awal elemen ke posisi mouse
          const offsetY = clientY - element.y1; // Menghitung offset Y dari titik awal elemen ke posisi mouse
          // Menyimpan elemen yang dipilih dengan offset
          setSelectedElement({...element, offsetX, offsetY });
        }
        //Ini memicu re-render tanpa mengubah state secara efektif, mungkin dimaksudkan untuk memperbarui tampilan
        setElements(prevState => prevState);
        
        // jika elemen yang dipilih berada di dalam elemen, maka set action ke "moving"
        // jika elemen yang dipilih berada di tepi elemen, maka set action ke "resizing"
        // ini akan mengubah tampilan kursor sesuai dengan posisi elemen yang dipilih
        if(element.position === "inside") {
          // Set aksi ke "moving"
          setAction("moving");
        } else {
          // Set aksi ke "resizing"
          setAction("resizing");
        }
      }
    } else{
      // ID elemen baru adalah panjang array elemen saat ini
      const id = elements.length;
      // Membuat elemen baru dengan titik awal dan akhir yang sama (untuk inisialisasi)
      const element = createElement(id, clientX, clientY, clientX, clientY, tool);
      // Menambahkan elemen baru ke array 'elements'
      setElements(prevState => [...prevState, element]);
      // Mengatur elemen yang baru dibuat sebagai elemen yang dipilih
      setSelectedElement(element);
      
      // Mengatur aksi ke "drawing"
      setAction("drawing");
    }
  };


  //fungsi untuk menghandle mouse move (saat mouse bergerak)
  const handleMouseMove = event => {
    const { clientX, clientY } = event; // mendapatkan posisi mouse

    if(tool === "selection") {
      // Mendapatkan elemen di posisi mouse
      const element = getElementAtPosition(clientX, clientY, elements);
      // Mengubah kursor mouse sesuai dengan posisi relatif terhadap elemen (resize, move, atau default)
      event.target.style.cursor = element
      ? cursorForPosition(element.position)
      : "default";
    }

    if (action === "drawing") {
       // Mendapatkan indeks elemen yang sedang digambar (elemen terakhir)
      const index = elements.length - 1;
       // Mendapatkan koordinat awal elemen
      const {x1, y1} = elements[index];
      // Memperbarui elemen terakhir dengan koordinat akhir mouse saat ini
      updatedElement(index, x1, y1, clientX, clientY, tool) ;
    } else if (action === "moving"){
      if(selectedElement.type === "pencil") {
        // Menghitung titik-titik baru untuk elemen pensil berdasarkan pergerakan mouse dan offset awal
        const newPoints = selectedElement.points.map((_, index) => ({
          x: clientX - selectedElement.xOffset[index], 
          y: clientY - selectedElement.yOffset[index]
        }))
        // Membuat salinan array elemen
        const elementsCopy = [...elements];
        // Memperbarui elemen pensil di salinan
        elementsCopy[selectedElement.id] = {
          ...elementsCopy[selectedElement.id],
          points: newPoints,
        };
        // Memperbarui state 'elements' dengan salinan yang dimodifikasi, menimpa riwayat
        setElements(elementsCopy, true);
      }else {
        //Mendapatkan properti elemen yang dipilih
        const {id, x1, x2, y1, y2, type, offsetX, offsetY} = selectedElement;
        //Menghitung lebar elemen
        const width = x2 - x1; 
        // Menghitung tinggi elemen
        const height = y2 - y1;
        // Menghitung posisi X1 baru berdasarkan posisi mouse dan offset
        const newX1 = clientX - offsetX;
        // Menghitung posisi Y1 baru berdasarkan posisi mouse dan offset
        const newY1 = clientY - offsetY;
        // Memperbarui elemen dengan koordinat baru (menggeser seluruh elemen)
        updatedElement(id, newX1, newY1, newX1 + width, newY1 + height, type);
      }
    }else if (action === "resizing"){
      // Mendapatkan properti elemen yang dipilih
      const {id, type, position, ...coordinates} = selectedElement;
      //Menghitung koordinat baru setelah resize
      const {x1, y1, x2, y2} = resizedCoordinates(clientX, clientY, position, coordinates);
      // Memperbarui elemen dengan koordinat baru
      updatedElement(id, x1, y1, x2, y2, type);
    }
  };

  
  
  // fungsi untuk menghandle mouse up (saat mouse dilepas)
  const handleMouseUp = () => { 
    if (selectedElement){
      // Mendapatkan indeks elemen yang dipilih
      const index = selectedElement.id;
      // Mendapatkan ID dan tipe elemen
      const {id, type} = elements[index];
      //memberikan kordinat akhir pada elemen yang sedang digambar
      if ((action === "drawing" || action === "resizing") && adjustmentRequaired(type)) {
        // Menyesuaikan koordinat elemen.
        const {x1, y1, x2, y2} = adjustElementCordinates(elements[index]);
        // Memperbarui elemen dengan koordinat yang disesuaikan
        updatedElement(id, x1, y1, x2, y2, type);
      }
    }
    // Mengatur ulang aksi ke "none"
    setAction("none");
    // Mengatur elemen yang dipilih ke null
    setSelectedElement(null);
  };

//-------------------------------------------
//--------------------------------------------
  // Fungsi untuk menyimpan elemen-elemen gambar ke file JSON
  const handleSave = () => {
    // Memetakan setiap elemen untuk menghapus properti 'roughElement' (karena tidak dapat diserialisasi ke JSON)
    const elementsToSave = elements.map(el => {
      //untuk mendapatkan 'roughElement' dan sisa properti
      const { roughElement, ...rest } = el;
      // Mengembalikan elemen tanpa 'roughElement'
      return rest;
    });
    //Membuat Blob (Binary Large Object) dari data JSON yang diserialisasi
    const blob = new Blob([JSON.stringify(elementsToSave)], { type: "application/json" });
    // Membuat URL objek dari Blob
    const url = URL.createObjectURL(blob);
    // Membuat elemen anchor (<a>)
    const a = document.createElement('a');
    // Mengatur atribut href ke URL objek
    a.href = url;
    // Mengatur nama file unduhan
    a.download = 'drawing.json';
    // Memicu klik pada elemen anchor untuk memulai unduhan
    a.click();
    // Melepaskan URL objek untuk membebaskan memori
    URL.revokeObjectURL(url);
  };
  //----------------------------------------------
  // Fungsi untuk memuat elemen-elemen gambar dari file JSON
  const handleLoad = event => {
    // Mendapatkan file pertama yang dipilih
    const file = event.target.files[0];
    if (!file) return;
     // Membuat objek FileReader
    const reader = new FileReader();
    // Ketika file selesai dibaca
    reader.onload = e => {
      // Mem-parse data JSON dari hasil bacaan file
      const loadedElementsData = JSON.parse(e.target.result);
      
      // Merehidrasi elemen-elemen yang dimuat: membuat ulang objek roughElement untuk garis dan persegi panjang
      const rehydratedElements = loadedElementsData.map(el => {
        if (el.type === "line" || el.type === "rectangle") {
          // Membuat ulang elemen dengan roughElement
          return createElement(el.id, el.x1, el.y1, el.x2, el.y2, el.type);
        }
        // Untuk tipe lain (misalnya "pencil"), kembalikan elemen asli
        return el;
      });

      // menganti current state dengan elemen pada file yang di load
      resetElements(rehydratedElements);
    };
     // Memulai membaca file sebagai teks
    reader.readAsText(file);
    // Mengatur ulang nilai input file agar event 'change' bisa dipicu lagi jika file yang sama dipilih
    event.target.value = null; 
  };

   // Fungsi untuk membuat gambar baru (mengosongkan canvas)
  const handleNew = () => {
  // Panggil fungsi reset 
  resetElements([]);
};


  //HTML
  return (
    <div>
      
      <div className="origin-file-actions" style={{ position: "fixed", top: 10, left: 10, zIndex: 1 }}>
        <button className="ui-button" onClick={handleNew}>New</button>

        <button onClick={handleSave}>Save</button>
        <button onClick={() => inputFile.current.click()}>Load</button> 
      </div>


      
      <div className="origin-tool-actions" style={{ position: "fixed", top: 10, right: 10, zIndex: 1 }}>
      
      <input
        type="radio"
        id="pencil"
        checked={tool === "pencil"}
        onChange={() => setTool("pencil")}
      />
      <label htmlFor="pencil">Pencil</label>

      {/* <input
        type="radio"
        id="eraser"
        checked={tool === "eraser"}
        onChange={() => setTool("eraser")}
      />
      <label htmlFor="eraser">Eraser</label> */}

      <input
        type="radio"
        id="line"
        checked={tool === "line"}
        onChange={() => setTool("line")}
      />
      <label htmlFor="line">Line</label>

      <input
        type="radio"
        id="rectangle"
        checked={tool === "rectangle"}
        onChange={() => setTool("rectangle")}
      />
      <label htmlFor="rectangle">Rectangle</label>

      <input
        type="radio"
        id="selection"
        checked={tool === "selection"}
        onChange={() => setTool("selection")}
      />
      <label htmlFor="selection">Selection</label>
      
      </div>
      
      

      <div className="origin-history-actions" style={{
        position: "fixed",
        bottom: "80px", // Jarak dari bawah
        left: 10,
        display: "flex", // Mengaktifkan Flexbox
        flexDirection: "column", // Menyusun item secara vertikal
        gap: "10px", // Memberi jarak antar tombol
        zIndex: 1,
      }}
    >
      <button onClick={undo}>Undo</button>
      <button onClick={redo}>Redo</button>
      </div>

      <input 
        type="file" 
        id="file" 
        ref={inputFile} 
        style={{display: 'none'}}
        onChange={handleLoad} 
      />

      <canvas 
          ref={canvasRef}
          id="canvas"
          width={canvasSize.width}
          height={canvasSize.height}
          style={{ display: "block", width: "100%", height: "100dvh" }}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
        >
          Canvas
      </canvas>
    </div> 
  );
};




export default App;