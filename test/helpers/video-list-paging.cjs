'use strict';
// The approved change to the Channel and Replay lists' paging (2026-12-30: a next page is asked for early and only added
// at the list's end), put back to what it was, so the source contracts go on comparing all the rest of it.
exports.undoEarlyPaging = (name, source) => {
  const back = (from, to) => { if (!source.includes(from)) throw new Error(`${name}: ${from}`); source = source.replaceAll(from, to); };
  if (name === 'bindVideoListAuto') {
    back('(kind, filter, grown = false) {', '(kind, filter) {');
    back('  if (grown && videoListThumbnails.observer) disconnectVideoListMore();\n  else { disconnectVideoListAuto(); bindVideoListThumbnails(); }\n', '  disconnectVideoListAuto();\n');
    back('bindVideoListAuto("channel", channelVideoState.channelId, true)', 'bindVideoListAuto("channel", channelVideoState.channelId)');
    back('bindVideoListAuto("replay", state.live.replayFilter, true)', 'bindVideoListAuto("replay", state.live.replayFilter)');
    back('  // (While cards are still being added, the end is not where it will be: growVideoListStep comes back here.)\n', '');
    back(' || videoListGrowth.rest.length', '');
    back(/  \/\/ Asked for well before[^]*?\n  s\.observer\.observe/.exec(source)?.[0] || 'the early watcher', `  s.observer = new IntersectionObserver(entries => {
    if (!entries.some(e => e.isIntersecting) || s.timer) return;
    s.timer = setTimeout(() => {
      s.timer = null;
      if (!target.isConnected || !sentinel.isConnected) return;
      const rect = sentinel.getBoundingClientRect();
      if (rect.top <= innerHeight + 320 && rect.bottom >= 0) void load();
    }, 250);
  }, {rootMargin:"0px 0px 320px 0px"});
  s.observer.observe`);
  }
  if (name === 'loadChannelVideos') {
    back('!s.selected && !(loadMore && growVideoList(channelListView))) renderLiveView();', '!s.selected) renderLiveView();');
    back('        if (!(loadMore && growVideoList(channelListView))) renderLiveView();', '        renderLiveView();');
  }
  if (name === 'loadReplayCenter') {
    back('!state.live.replaySelected && !(loadMore && replayListActive() && growVideoList(replayListView))) renderLiveView();', '!state.live.replaySelected) renderLiveView();');
    back('      if(!(loadMore && growVideoList(replayListView))) renderLiveView();', '      renderLiveView();');
  }
  return source;
};
