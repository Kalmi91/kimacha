// Where a tap that "starts the Big test" goes (the card's start button and the course bar share this). Until the saved
// state is loaded (`ready` false) a tap must not drop a run in progress: without ?new=1 the screen resumes the run,
// shows the stored result or starts a new run by itself.
export function bigTestStartRoute(running: boolean, ready: boolean): string {
  return running || !ready ? '/grammar/big-test' : '/grammar/big-test?new=1';
}
