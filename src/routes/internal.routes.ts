import { Router } from "express";
import handleCreateRide from "../controllers/createRide.controller.js";
import handleAcceptRide from "../controllers/acceptRide.controller.js";
import handleUnassignRide from "../controllers/unassignRide.controller.js";
import handlePaymentDetails from "../controllers/paymentDetails.controller.js";
import handleCompleteRide from "../controllers/completeRide.controller.js";

// called by other services only, never exposed through the gateway
const router = Router();

router.post("/rides", handleCreateRide);
router.post("/rides/accept", handleAcceptRide);
router.post("/rides/unassign", handleUnassignRide);
router.post("/rides/payment-details", handlePaymentDetails);
router.post("/rides/complete", handleCompleteRide);

export default router;
