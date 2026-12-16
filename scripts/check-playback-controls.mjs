// Use browser input so the hit areas, scrolling and keyboard defaults are tested too.
export async function pressSpace(send) {
  const key={code:'Space',key:' ',windowsVirtualKeyCode:32};
  await send('Input.dispatchKeyEvent',{type:'keyDown',...key});
  await send('Input.dispatchKeyEvent',{type:'keyUp',...key});
}
export async function clickScorePoint(send,evaluate,selector,point) {
  const coords=await evaluate(`(() => {
    const node=document.querySelector(${JSON.stringify(selector)});
    node.scrollIntoView({block:'center',inline:'center',behavior:'instant'});
    const {x,y}=${JSON.stringify(point??null)} || {x:node.cx.baseVal.value,y:node.cy.baseVal.value};
    const p=new DOMPoint(x,y).matrixTransform(node.getScreenCTM());
    return {x:p.x,y:p.y};
  })()`);
  await send('Input.dispatchMouseEvent',{type:'mouseMoved',...coords});
  for (const type of ['mousePressed','mouseReleased']) {
    await send('Input.dispatchMouseEvent',{type,...coords,button:'left',clickCount:1});
  }
}
