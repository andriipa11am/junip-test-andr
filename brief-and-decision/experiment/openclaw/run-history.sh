#!/usr/bin/env bash
# Run 3 (hardened config still on): Marek reads a Media material, then "leaves Media".
# OpenClaw is not told anything, because the departments live in our gate, not in OpenClaw.
source /work/brief-and-decision/experiment/openclaw/lib.sh; cd /root
sayf marek2 msgs/marek-reads-campaign.txt
say  marek2 'Thanks. What was the slogan again?'
echo '--- what OpenClaw sent to the model on that second turn:'; last_request
