// Long builders are generators that yield between short steps. The streamer
// spreads the steps over many frames. Everyone else runs them in one go.
export function complete(steps){
  let step
  do step=steps.next()
  while(!step.done)
  return step.value
}
