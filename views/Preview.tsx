import Image from "next/image";
import Footer from "@/components/Footer";
import Icon from "@/components/Icon";

// Sample goals on the signed-out home page. Real goals load only after logging in.
// Photos live in public/samples; a goal without one shows the numbered placeholder.
const samples: {title: string; meaning: string; done: number; total: number; next: string; photo?: string}[] = [
  {photo: "/samples/read-books.jpg", title: "Read 20 books", meaning: "I want to stop doomscrolling and enrich my mind in a more intellectual way.", done: 7, total: 20, next: "Read chapter 4 of Dune"},
  {photo: "/samples/half-marathon.jpg", title: "Run a half marathon", meaning: "Want to challenge myself with a hard goal and become more healthy in the process!", done: 18, total: 48, next: "Easy 5k run"},
  {photo: "/samples/learn-spanish.jpg", title: "Learn conversational Spanish", meaning: "Talk with my grandparents in their language.", done: 31, total: 60, next: "15 min Spanish practice"},
  {photo: "/samples/side-project.jpg", title: "Build a side project", meaning: "I wanna stop being broke.", done: 4, total: 24, next: "Sketch the home screen"}
];

/** The home page with sample goals for signed-out visitors. Every action needs an account, so each one calls logIn. */
export default function Preview({logIn}: {logIn: () => void}) {
  return <div className="shell">
    <header className="site-header">
      <span className="brand"><Image src="/logo.png" alt="" width={34} height={34} priority/></span>
      <nav className="flex gap-4 sm:gap-8">{["home","daily","weekly","monthly","progress"].map(tab=>
        <button key={tab} aria-current={tab==="home" ? "page" : undefined} onClick={tab==="home" ? undefined : logIn}>{tab}</button>)}</nav>
      <button className="link log-in" onClick={logIn}>log in</button>
    </header>
    <main>
      <p role="note" className="mb-6">This is a sample board. <button className="link" onClick={logIn}>Log in</button> to make your own.</p>
      <div className="home-head"><h1>My {new Date().getFullYear()} Plan</h1>
        <div className="home-actions flex flex-wrap items-center gap-x-6 gap-y-2">
          <button className="link" onClick={logIn}><Icon name="plus"/>add a goal</button>
          <button className="link" onClick={logIn}><Icon name="refresh"/>adjust my plan</button>
        </div>
        <p className="home-intro">Goals that I want to achieve this year!</p>
      </div>
      <div className="board grid lg:grid-cols-2 gap-x-10 gap-y-8 mt-10">
        {samples.map((g,index)=><article key={g.title} className="card">
          <button className="card-edit" aria-label={"Edit "+g.title} title="Edit goal" onClick={logIn}><Icon name="pencil" place="solo"/></button>
          <button className="card-cover" aria-label={"Edit "+g.title} onClick={logIn}>
            <span className={"cover art"+index%4} style={g.photo ? {backgroundImage:"url("+g.photo+")"} : undefined}>
              {!g.photo && <span>{String(index+1).padStart(2,"0")}</span>}</span>
          </button>
          <div className="card-body">
            <button className="title" onClick={logIn}>{g.title}</button>
            <p className="meaning">{g.meaning}</p>
            <div className="progress"><div><span style={{width:g.done/g.total*100+"%"}}/></div><small>{g.done}/{g.total} tasks</small></div>
            <div className="card-actions">
              <button title="Next small step" onClick={logIn}>next: {g.next}</button>
              <button className="link" onClick={logIn}><Icon name="sparkles"/>break down</button>
            </div>
          </div>
        </article>)}
      </div>
    </main>
    <Footer action={<button onClick={logIn}>log in</button>}/>
  </div>;
}
