// Local curation only. Each group of four follows pages 5–14 of the book.
const references = [
  ["01.jpg", "Dahl · View of Dresden by Moonlight"],
  ["02.png", "Grimshaw · Liverpool from Wapping"],
  ["03.jpg", "Grimshaw · Shipping on the Clyde"],
  ["04.jpg", "Grimshaw · Whitby from Scotch Head"],
  ["05.jpg", "Hasui · Evening snow on the canal"],
  ["06.jpg", "Hasui · Rain at Maekawa"],
  ["07.png", "Hasui · Bridge in the rain"],
  ["08.jpg", "Kōitsu · Evening at Ushigome"],
  ["09.jpg", "Pissarro · Boulevard Montmartre at night"],
  ["10.jpg", "Pissarro · Spring on the boulevard"],
  ["11.jpg", "Pissarro · A winter morning"],
  ["12.jpg", "Pissarro · Rain on the boulevard"],
  ["13.jpg", "Ault · Bright Light at Russell’s Corners"],
  ["14.png", "Ault · Russell’s Corners at night"],
  ["15.jpg", "Ault · The Ricks Barn, Woodstock"],
  ["16.jpg", "Hopper · Gas"],
  ["17.jpg", "Le Sidaner · La Table dans la verdure"],
  ["18.jpg", "Le Sidaner · Garden table at dusk"],
  ["19.jpg", "Le Sidaner · A Canal in Bruges at Dusk"],
  ["20.jpg", "Le Sidaner · La Table sous la tonnelle"],
  ["21.jpg", "Bruegel · Hunters in the Snow"],
  ["22.jpg", "Bruegel · The Harvesters"],
  ["23.jpg", "Bruegel · The Return of the Herd"],
  ["24.jpg", "Avercamp · Winter Landscape with Skaters"],
  ["25.jpg", "Loutherbourg · Coalbrookdale by Night"],
  ["26.jpg", "Wright of Derby · An Iron Forge"],
  ["27.jpg", "Scott · Iron and Coal"],
  ["28.jpg", "Menzel · The Iron Rolling Mill"],
  ["29.jpg", "Sohlberg · Winter Night in the Mountains"],
  ["30.jpg", "Sohlberg · Fisherman’s Cottage"],
  ["31.jpg", "Sohlberg · Street in Røros in Winter"],
  ["32.png", "Gallen-Kallela · Lake Keitele"],
  ["33.jpg", "Whistler · Old Battersea Bridge"],
  ["34.jpg", "Whistler · The Falling Rocket"],
  ["35.jpg", "Inness · The Home of the Heron"],
  ["36.jpg", "Tryon · Evening Landscape"],
  ["37.jpg", "Böcklin · Isle of the Dead"],
  ["38.jpg", "Böcklin · Isle of Life"],
  ["39.jpg", "Degouve de Nuncques · The Pink House"],
  ["40.jpg", "Khnopff · The Abandoned City"],
].map(([file, caption]) => ({ src: "../brief/refs/" + file, caption }));

const boards = [
  ["Romantic nocturnes", "Trace the skyline. Where does a broken patch of moonlight become the brightest thing in the city?"],
  ["Japanese shin-hanga", "Find two flat color plates. Which fine marks let you feel the weather without losing those shapes?"],
  ["Urban Impressionism", "Look at a single dab, then step back. At what distance does it turn into a person?"],
  ["American Precisionism", "Follow the edge of the light. Which planes disappear when it stops?"],
  ["Domestic Intimism", "Find the smallest sign of a person. How much of their routine can you infer?"],
  ["Northern Renaissance", "Start near your feet. Which path leads to the next small group of people?"],
  ["Industrial Romanticism", "Follow the heat from its source. Where do you see it again in a surface or a cloud?"],
  ["Nordic Symbolism", "Find one small shape that tells you how far away the ridge or shore must be."],
  ["Tonalism", "Find an edge that vanishes into the next tone. How few values would preserve the view?"],
  ["Dreamlike Symbolism", "Where does the architecture first feel strange? Try covering that one detail."]
].map(([name, cue], i) => ({ name, cue, works: references.slice(4 * i, 4 * i + 4) }));

const byId = id => document.getElementById(id);
const wall = byId("wall");
const detail = byId("detail");
const files = byId("files");
const blind = byId("blind");
const mono = byId("mono");
const number = n => String(n + 1).padStart(2, "0");
let entries = boards;
let current = 0;

function picture(work, fallback) {
  const image = new Image();
  image.alt = blind.checked ? fallback : work.caption;
  image.src = work.src;
  return image;
}

function renderWall() {
  const studying = entries === boards;
  byId("heading").textContent = studying ? "Study wall" : "Still review";
  byId("hint").textContent = studying
    ? "Choose a style to study its four references, or load your own stills for a blind review."
    : "Compare the silhouettes. Stills stay on this device and clear when you return to the studies.";
  byId("load").textContent = studying ? "Load stills" : "Studies";
  byId("exercise").hidden = !studying || blind.checked;
  document.body.classList.toggle("mono", mono.checked);
  wall.replaceChildren();
  entries.forEach((entry, i) => {
    const button = document.createElement("button");
    const label = document.createElement("span");
    const index = document.createElement("small");
    index.textContent = number(i);
    label.append(index);
    if (!blind.checked) label.append(entry.name);
    const description = blind.checked ? "Image " + number(i) : entry.name;
    button.setAttribute("aria-label", "View " + description);
    button.append(picture(entry.works[0], description), label);
    button.onclick = () => {
      showDetail(i);
      detail.showModal();
    };
    wall.append(button);
  });
}

function showDetail(i) {
  current = (i + entries.length) % entries.length;
  const entry = entries[current];
  byId("index").textContent = number(current) + " / " + entries.length;
  byId("previous").hidden = byId("next").hidden = entries.length === 1;
  byId("title").textContent = blind.checked ? "Study " + number(current) : entry.name;
  byId("cue").hidden = blind.checked || !entry.cue;
  byId("cue").textContent = blind.checked ? "" : entry.cue || "";
  const works = byId("works");
  works.replaceChildren();
  entry.works.forEach((work, j) => {
    const figure = document.createElement("figure");
    figure.append(picture(work, "Image " + number(j)));
    if (!blind.checked && entry.works.length > 1) {
      const caption = document.createElement("figcaption");
      caption.textContent = work.caption;
      figure.append(caption);
    }
    works.append(figure);
  });
  detail.scrollTop = 0;
}

mono.onchange = () => document.body.classList.toggle("mono", mono.checked);
blind.onchange = renderWall;
byId("close").onclick = () => detail.close();
byId("previous").onclick = () => showDetail(current - 1);
byId("next").onclick = () => showDetail(current + 1);
detail.onkeydown = event => {
  if (event.key === "ArrowRight") showDetail(current + 1);
  if (event.key === "ArrowLeft") showDetail(current - 1);
};
detail.onclose = () => byId("works").replaceChildren();

byId("load").onclick = () => {
  byId("error").hidden = true;
  if (entries === boards) return files.click();
  for (const entry of entries) URL.revokeObjectURL(entry.works[0].src);
  entries = boards;
  blind.checked = mono.checked = false;
  renderWall();
};

files.onchange = async () => {
  const selected = Array.from(files.files);
  files.value = "";
  if (!selected.length) return;
  const load = byId("load");
  load.disabled = true;
  const stills = [];
  for (const file of selected) {
    if (!["image/jpeg", "image/png", "image/webp", "image/avif"].includes(file.type)) continue;
    const src = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = src;
      await image.decode();
      stills.push({ name: file.name, works: [{ src, caption: file.name }] });
    } catch {
      URL.revokeObjectURL(src);
    }
  }
  if (stills.length !== selected.length) {
    byId("error").textContent = "Some files could not be opened. Choose PNG, JPEG, WebP or AVIF stills.";
    byId("error").hidden = false;
  }
  if (stills.length) {
    entries = stills;
    blind.checked = mono.checked = true;
    renderWall();
  }
  load.disabled = false;
};

renderWall();
