#!/bin/bash
# feed.sh W NAME : wait until the game's mic is on, then play build/dist/__t/NAME.wav into the recognizer
./d.sh $1 "eval (async()=>{for(let i=0;i<300&&!recvoc.state().on;i++)await new Promise(r=>setTimeout(r,100));await new Promise(r=>setTimeout(r,400));return 'fed '+(await recvoc.feed('/__t/$2.wav'))})()"
