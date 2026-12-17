// Render the same redacted report as printable HTML. One A4 canvas is reused.
export function reportPdf(html:string) {
  const doc = new DOMParser().parseFromString(html,"text/html");
  const canvas=document.createElement("canvas");
  canvas.width=1240;
  canvas.height=1754;
  const ctx=canvas.getContext("2d");
  if(!ctx) throw new Error("PDF rendering unavailable. Choose printable HTML.");
  const parts:BlobPart[]=[];
  const offsets:number[]=[0];
  let size=0;
  const put=(data:string|Uint8Array<ArrayBuffer>)=>{
    const bytes=typeof data==="string"?new TextEncoder().encode(data):data;
    size+=bytes.byteLength;
    parts.push(bytes);
  };
  const object=(id:number,body:string)=>{
    offsets[id]=size;
    put(id+" 0 obj\n"+body+"\n");
  };
  put("%PDF-1.4\n");
  object(1,"<< /Type /Catalog /Pages 2 0 R >>\nendobj");
  const kids:string[]=[];
  let y=0;
  function start(){
    ctx!.fillStyle="white";
    ctx!.fillRect(0,0,1240,1754);
    ctx!.fillStyle="#086857";
    ctx!.fillRect(0,0,1240,18);
    ctx!.font="bold 24px Arial";
    ctx!.fillText("TIXORA SHIELD     /     ASSESSMENT REPORT",88,86);
    ctx!.fillText("CONFIDENTIAL                                      "+(kids.length+1),88,1692);
    y=155;
  }
  function finish(){
    const id=3+kids.length*3;
    kids.push(id+" 0 R");
    object(id,"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /I "+(id+1)+" 0 R >> >> /Contents "+(id+2)+" 0 R >>\nendobj");
    const bytes=Uint8Array.from(atob(canvas.toDataURL("image/jpeg",0.91).split(",")[1]),c=>c.charCodeAt(0));
    object(id+1,"<< /Type /XObject /Subtype /Image /Width 1240 /Height 1754 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length "+bytes.length+" >>\nstream");
    put(bytes);
    put("\nendstream\nendobj\n");
    const draw="q 595 0 0 842 0 0 cm /I Do Q\n";
    object(id+2,"<< /Length "+draw.length+" >>\nstream\n"+draw+"endstream\nendobj");
  }
  start();
  for(const el of doc.querySelectorAll("h1,h2,h3,p")){
    const text=el.textContent?.trim();
    if(!text) continue;
    const heading=el.tagName!=="P";
    const font=el.tagName==="H1"?46:heading?32:25;
    if(heading) y+=22;
    if(y> (el.tagName==="H2" && el.nextElementSibling?.tagName==="ARTICLE"?1380:heading?1510:1610)){finish();start()}
    const style=()=>{
      ctx.font=(heading?"bold ":"")+font+"px Arial";
      ctx.fillStyle=heading?"#075748":"#172339";
    };
    style();
    function line(value:string){
      if(y>1610){finish();start();style()}
      ctx!.fillText(value,88,y);
      y+=font+12;
    }
    for(const paragraph of text.split("\n")){
      let row="";
      for(const word of paragraph.split(/\s+/)){
        if(row && ctx.measureText(row+" "+word).width>1060){line(row);row=""}
        if(row) row+=" ";
        if(ctx.measureText(word).width<=1060) row+=word;
        else for(const c of word){
          if(ctx.measureText(row+c).width>1060){line(row);row=""}
          row+=c;
        }
      }
      line(row);
    }
    if(el.hasAttribute("data-count")){
      const max=Number(el.nextElementSibling?.getAttribute("max")) || 1;
      ctx.fillStyle="#e6edf1";
      ctx.fillRect(88,y-20,600,10);
      ctx.fillStyle="#087568";
      ctx.fillRect(88,y-20,600*Number(el.getAttribute("data-count"))/max,10);
    }
    y+=10;
  }
  finish();
  object(2,"<< /Type /Pages /Count "+kids.length+" /Kids ["+kids.join(" ")+"] >>\nendobj");
  const xref=size;
  put("xref\n0 "+offsets.length+"\n0000000000 65535 f \n");
  for(const n of offsets.slice(1)) put(String(n).padStart(10,"0")+" 00000 n \n");
  put("trailer\n<< /Size "+offsets.length+" /Root 1 0 R >>\nstartxref\n"+xref+"\n%%EOF\n");
  return new Blob(parts,{type:"application/pdf"});
}
