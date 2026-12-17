#include <piper.h>
#include <string.h>

void *open_voice(const char *path,const char *config) {
    return piper_create(path,config,"/usr/local/share/espeak-ng/espeak-ng-data");
}

int speak(void *voice, const char *text, float speed, float *out, int capacity, int *rate) {
    piper_synthesize_options opt = piper_default_synthesize_options(voice);
    opt.length_scale = 1.0f / speed;
    if (piper_synthesize_start(voice,text,&opt)!=PIPER_OK) return -1;
    piper_audio_chunk chunk = {0};
    int rc, n = 0;
    do {
        rc = piper_synthesize_next(voice,&chunk);
        if (rc<0 || chunk.num_samples > (size_t)(capacity-n)) return -1;
        if (chunk.num_samples) {
            memcpy(out+n,chunk.samples,chunk.num_samples*sizeof(float));
            n += chunk.num_samples;
            *rate = chunk.sample_rate;
        }
    } while(rc==PIPER_OK);
    return n;
}
