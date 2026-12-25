import { Router } from "express";
import handleCreateRide from "../controllers/createRide.controller.js";
import handleAcceptRide from "../controllers/acceptRide.controller.js";
import handleUnassignRide from "../controllers/unassignRide.controller.js";

// called by other services only, never exposed through the gateway
const router = Router();

router.post("/rides", handleCreateRide);
router.post("/rides/accept", handleAcceptRide);
router.post("/rides/unassign", handleUnassignRide);

export default router;
