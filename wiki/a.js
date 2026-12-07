/* Infobox audio: ONE speaker button left of the title (never changes to play/pause).
 * Click = add .is-playing (echo rings start) + play. Click again = remove .is-playing, pause, currentTime = 0.
 * Audio ends / errors = echo removed. Only one audio plays at a time. Echo is decoration only (CSS). */
(function () {
    if (window.__awflAudioInit) return; window.__awflAudioInit = true;
    function boxOf(el) { return el && el.closest ? el.closest('.awfl-audio') : null; }
    function getAudio(box) {
        var a = box.querySelector('audio.awfl-audio-el') || box.querySelector('audio');
        if (!a) { /* older cached markup with only data-src */
            a = document.createElement('audio'); a.className = 'awfl-audio-el'; a.preload = 'none';
            a.src = box.getAttribute('data-src') || ''; box.appendChild(a);
        }
        return a;
    }
    function setPlaying(box, on) {
        box.classList.toggle('is-playing', !!on);
        var b = box.querySelector('.awfl-audio-btn');
        if (b) b.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
    function stopBox(box) {
        var a = getAudio(box);
        setPlaying(box, false);
        a.pause();
        try { a.currentTime = 0; } catch (e) {}
    }
    function stopOthers(exceptBox) {
        var list = document.querySelectorAll('.awfl-audio');
        for (var i = 0; i < list.length; i++) if (list[i] !== exceptBox) {
            var el = list[i].querySelector('audio');
            if (list[i].classList.contains('is-playing') || (el && !el.paused)) stopBox(list[i]);
        }
    }
    function toggle(box) {
        var a = getAudio(box);
        if (box.classList.contains('is-playing') || !a.paused) { stopBox(box); return; }
        stopOthers(box);
        setPlaying(box, true);
        var pr; try { pr = a.play(); } catch (e) { setPlaying(box, false); return; }
        if (pr && pr.catch) pr.catch(function () { setPlaying(box, false); });
    }
    document.addEventListener('click', function (e) {
        var t = e.target.closest ? e.target.closest('.awfl-audio-btn') : null;
        if (!t) return;
        var box = boxOf(t); if (!box) return;
        e.preventDefault();
        toggle(box);
    });
    /* media events don't bubble -> capture on document */
    function on(type, fn) { document.addEventListener(type, function (e) { var a = e.target; if (a && a.classList && a.classList.contains('awfl-audio-el')) { var box = boxOf(a); if (box) fn(box, a); } }, true); }
    on('play', function (box, a) { stopOthers(box); });
    on('ended', function (box, a) { setPlaying(box, false); try { a.currentTime = 0; } catch (e) {} });
    on('pause', function (box) { setPlaying(box, false); });
    on('error', function (box) { setPlaying(box, false); });
})();
