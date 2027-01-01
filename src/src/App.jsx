
import React from 'react';

function App() {
  return (
    <div className="app">
      <header>
        <h1>🎬 AI Shorts Video Maker</h1>
        <p>Buat YouTube Shorts profesional dengan bantuan AI.</p>
      </header>

      <main>
        <section className="upload-box">
          <h2>Upload Video Podcast</h2>
          <p>Pilih video yang ingin diubah menjadi YouTube Shorts.</p>

          <input type="file" accept="video/*" />

          <button>Mulai Membuat Shorts</button>
        </section>
      </main>

      <footer>
        AI Shorts Video Maker © 2027
      </footer>
    </div>
  );
}

export default App;
